// worker/src/utils/withLinkedIn.ts
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { getLinkedInSession } from "../../../db/linkedinSession.ts";

/** Custom error that callers can catch to treat as "not connected" */
export class LinkedInSessionError extends Error {
  code = "LINKEDIN_SESSION_INVALID";
  constructor(message = "LinkedIn session invalid") {
    super(message);
    this.name = "LinkedInSessionError";
  }
}

/* ─────────────────── Types & helpers ─────────────────── */
type Cookie = {
  name: string; value: string; domain?: string; path?: string;
  expires?: number; httpOnly?: boolean; secure?: boolean; sameSite?: "Lax" | "None" | "Strict";
};

type StorageState = { cookies?: Cookie[]; origins?: any[] };

function isChromeError(u: string) { return /^chrome-error:\/\//i.test(u) || /^about:blank$/i.test(u); }
function isLoginOrCheckpoint(u: string) { return /\/uas\/login|\/checkpoint\//i.test(u); }

/** Try to accept any cookie banners */
export async function maybeAcceptCookies(page: Page) {
  try {
    const sel = [
      'button:has-text("Accept")',
      'button:has-text("I agree")',
      'button:has-text("Allow all")',
      'button.artdeco-button--primary',
      '[data-test-global-alert-accept]',
    ].join(",");
    const btn = await page.$(sel);
    if (btn) await btn.click().catch(() => {});
  } catch {}
}

/** Normalize whatever is in DB into a Playwright storageState object */
function normalizeStorageState(raw: unknown): StorageState | null {
  if (!raw) return null;

  let obj: any = raw;
  if (typeof obj === "string") {
    try { obj = JSON.parse(obj); } catch { return null; }
  }
  if (obj && typeof obj === "object" && (obj.storage_state || obj.session_json)) {
    obj = obj.storage_state ?? obj.session_json;
  }
  if (!obj || typeof obj !== "object") return null;

  const cookies: Cookie[] = Array.isArray(obj.cookies) ? obj.cookies : [];
  const origins: any[] = Array.isArray(obj.origins) ? obj.origins : [];

  const saneCookies = cookies
    .filter((c) => c && c.name && c.value)
    .map((c) => ({
      ...c,
      domain: c.domain?.startsWith(".") ? c.domain : (c.domain || ".www.linkedin.com"),
      path: c.path || "/",
      // Playwright expects seconds since epoch; if bad, omit
      expires: typeof c.expires === "number" ? c.expires : undefined,
    }));

  if (saneCookies.length === 0) return null;
  return { cookies: saneCookies, origins };
}

/** Tolerant goto that ignores LI redirect loops */
async function safeGoto(page: Page, url: string) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  } catch (e: any) {
    const msg = String(e?.message || "");
    if (!msg.includes("ERR_TOO_MANY_REDIRECTS")) throw e;
    // swallow redirect loop — we’ll continue with whatever URL we got
  }
}

/** Warm session (feed → /), verify not bounced to login */
async function warmSession(page: Page, debug = false) {
  await safeGoto(page, "https://www.linkedin.com/feed/");
  await maybeAcceptCookies(page);
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  let u = page.url();

  if (isLoginOrCheckpoint(u)) {
    throw new LinkedInSessionError("Session invalid: redirected to login/checkpoint");
  }
  // after visiting /feed and reading const u = page.url();
if (isChromeError(u)) {
  if (debug) console.log("[LI] warmup chrome-error on /feed; retrying /");

  // Try home once
  await page.goto("https://www.linkedin.com/", { waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});

  // If it *still* happens, hard reload one time
  if (/^chrome-error:\/\//i.test(page.url())) {
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  }
}

}

/* ─────────────────── Main context helper ─────────────────── */
/**
 * Open a Playwright context with the saved LinkedIn session for `userId`,
 * warm it up, and run `fn(context, page)`. Retries once on random nav hiccups.
 */
// worker/src/utils/withLinkedIn.ts (replace the launch/newContext section)

import path from "path";
import fs from "fs";

// ...

export default async function withLinkedIn<T>(
  userId: string,
  fn: (context: BrowserContext, page: Page) => Promise<T>,
  opts?: { headless?: boolean; timeoutMs?: number; debug?: boolean }
): Promise<T> {
  const headless = opts?.headless ?? (process.env.LI_HEADLESS === "1");
  const timeoutMs = opts?.timeoutMs ?? 60000;
  const debug = !!opts?.debug;

  // 1) load cookies from DB (keep your normalizeStorageState code as-is)
  const stateRaw = await getLinkedInSession(userId);
  const storageState = normalizeStorageState(stateRaw);
  if (!storageState?.cookies?.length) {
    throw new LinkedInSessionError("No LinkedIn session stored (no cookies)");
  }

  // 2) persistent user profile dir (sticky like PhantomBuster)
  const profilesRoot = path.resolve(process.cwd(), "server", ".li-profiles");
  fs.mkdirSync(profilesRoot, { recursive: true });
  const userDataDir = path.join(profilesRoot, userId);

  const args: string[] = [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--force-color-profile=srgb",
    "--no-first-run",
    "--disable-features=Translate,AutofillServerCommunication",
  ];
  if (process.env.LI_PROXY) args.push(`--proxy-server=${process.env.LI_PROXY}`);

  let context: BrowserContext | null = null;
  try {
    // persistent context (this *is* the browser)
    context = await chromium.launchPersistentContext(userDataDir, {
      headless: !!headless ? true : false,     // default headful; PB-like
      args,
      viewport: { width: 1366, height: 860 },
      locale: "en-US",
      timezoneId: "Asia/Kolkata",
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      // IMPORTANT: don’t block images/fonts — LinkedIn often won’t hydrate
      recordVideo: undefined,
      // preload cookies into the profile for the first run of this dir
      storageState, // Playwright will merge these the first time
      acceptDownloads: false,
      ignoreHTTPSErrors: true,
      slowMo: process.env.LI_SLOWMO ? Number(process.env.LI_SLOWMO) : 50, // human-ish
    });

    const page = await context.newPage();
    page.setDefaultNavigationTimeout(timeoutMs);
    page.setDefaultTimeout(Math.max(10000, timeoutMs - 5000));

    // Warmup & cookie banner
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
    await maybeAcceptCookies(page);
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});

    const u = page.url();
    if (/\/uas\/login|\/checkpoint\//i.test(u)) {
      throw new LinkedInSessionError("Session invalid: redirected to login/checkpoint");
    }
    if (/^chrome-error:\/\//i.test(u) || /^about:blank$/i.test(u)) {
      // One retry via homepage
      if (debug) console.log("[LI] chrome-error on warmup; retrying /");
      await page.goto("https://www.linkedin.com/", { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    }

    const result = await fn(context, page);

    await context.close().catch(() => {});
    return result;
  } catch (err) {
    try { await context?.close(); } catch {}
    throw err;
  }
}

/* ─────────────────── UI helpers used by scrapers ─────────────────── */

// put near the other helpers
async function forceGoToVertical(page: Page, vertical: "people"|"companies", q: string, debug = false) {
  const path = vertical === "people" ? "people" : "companies";
  const href = `https://www.linkedin.com/search/results/${path}/?keywords=${encodeURIComponent(q)}&origin=GLOBAL_SEARCH_HEADER`;
  if (debug) console.log("[LI] forceGoToVertical →", href);

  await page.evaluate((u) => { try { window.location.assign(u as string); } catch {} }, href).catch(() => {});
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});

  // NEW: verify we didn’t land on chrome-error/login and that the SERP shell is present
  const u1 = page.url();
  const isChromeErr = /^chrome-error:\/\//i.test(u1) || /^about:blank$/i.test(u1);
  const isLogin = /\/uas\/login|\/checkpoint\//i.test(u1);

  if (isLogin) throw new Error("Session invalid: redirected to login/checkpoint");
  if (isChromeErr) {
    if (debug) console.log("[LI] vertical URL → chrome-error, retrying from /feed via UI");
    // retry once from feed
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    return; // caller will runTopBarSearch again
  }

  // wait for any SERP shell (tolerant)
  const shellSelectors = [
    "[data-search-results-container]",
    ".reusable-search__result-container",
    ".search-results__list",
    "ul.reusable-search__entity-result-list",
    ".scaffold-finite-scroll",
    "main.search-scaffold-v2",
    "[data-test-search-results]",
    "[data-view-name='search-results']",
    "div.search-results-page",
  ].join(",");
  await page.waitForSelector(shellSelectors, { timeout: 8000 }).catch(() => {});
}



/** Type into the global LinkedIn search and submit (handles hidden/toggled input variants). */
// worker/src/utils/withLinkedIn.ts
// change signature to accept desired vertical
export async function runTopBarSearch(
  page: Page,
  q: string,
  debug = false,
  desiredVertical?: "people" | "companies"
) {
  await maybeAcceptCookies(page);

  try {
    await page.waitForSelector(
      "header.global-nav, [data-test-global-nav], [data-test-global-nav-link], nav.global-nav",
      { timeout: 8000 }
    );
  } catch {}

  // try the '/' keyboard shortcut to focus
  try { await page.keyboard.press("/"); await page.waitForTimeout(150); } catch {}

  // open toggle if present
  const toggles = [
    "button.global-nav__search-toggle",
    'button[aria-label*="Search"]',
    'button[aria-label*="Open search"]',
    "[data-test-global-nav-search-toggle]",
    ".search-global-typeahead__collapsed-search-button",
    'button[aria-haspopup="dialog"]',
  ];
  for (const sel of toggles) {
    const btn = await page.$(sel).catch(() => null);
    if (btn) { await btn.click().catch(() => {}); await page.waitForTimeout(200); }
  }

  const inputSelectors = [
    'div[role="dialog"] input[role="combobox"]',
    'div[role="dialog"] input[type="search"]',
    'input[placeholder*="Search"][role="combobox"]',
    'input[aria-label="Search"]',
    'input[placeholder="Search"]',
    "input.search-global-typeahead__input",
    'input[role="combobox"]',
    '[data-id="typeahead-input"] input',
    'input[aria-controls*="typeahead"]',
    'input[aria-label*="Search for"]',
    'input[aria-label*="Search by keyword"]',
    'input[type="search"]',
    'div[role="search"] input',
  ];

  let inputSel: string | null = null;
  for (const sel of inputSelectors) {
    const el = await page.$(sel).catch(() => null);
    if (el) { inputSel = sel; break; }
  }

  // 🔁 No visible input? Jump directly to the *desired* vertical, not /all
  if (!inputSel) {
    if (debug) console.log("[LI] no input found; fallback directly to vertical URL");
    await forceGoToVertical(page, desiredVertical ?? "companies", q, debug);
    return;
  }

  await page.click(inputSel, { delay: 30 }).catch(() => {});
  try { await page.keyboard.down("Control"); await page.keyboard.press("A"); await page.keyboard.up("Control"); } catch {}
  try { await page.keyboard.down("Meta"); await page.keyboard.press("A"); await page.keyboard.up("Meta"); } catch {}

  await page.keyboard.type(q, { delay: 12 });
  await page.keyboard.press("Enter");

  await Promise.race([
    page.waitForURL(/\/search\//, { timeout: 10000 }),
    page.waitForSelector(
      '[data-search-results-container], .search-results-container, .reusable-search__result-container, .search-results__list, ul.reusable-search__entity-result-list, .scaffold-finite-scroll, [data-view-name="search-results"]',
      { timeout: 10000 }
    ),
  ]).catch(() => {});

  if (debug) console.log("[LI] search typed:", q, "→", page.url());
}



/** Click the vertical tab if we aren't already on it (supports People / Companies) */
export async function ensureVertical(page: Page, expectedLabel: RegExp, debug = false, q?: string) {
  const clickOnce = async () => {
    const candidates = [
      'button[role="tab"][data-search-vertical]',
      'a[role="tab"][data-test-search-vertical]',
      '[data-test-search-vertical-nav] button[role="tab"]',
      '[data-test-search-vertical-nav] a[role="tab"]',
      'nav[aria-label*="Search"] a[role="tab"]',
      'nav[aria-label*="Search"] button[role="tab"]',
      'button:has-text("People")',
      'button:has-text("Companies")',
      'a:has-text("People")',
      'a:has-text("Companies")',
    ];
    const tabs = await page.$$(candidates.join(",")).catch(() => []);
    for (const t of tabs) {
      const label = (await t.innerText().catch(() => "")) || "";
      if (expectedLabel.test(label)) {
        await t.click({ delay: 30 }).catch(() => {});
        await Promise.race([
          page.waitForLoadState("domcontentloaded", { timeout: 8000 }),
          page.waitForURL(/linkedin\.com\/search\/results\//, { timeout: 8000 }),
        ]).catch(() => {});
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < 3; i++) {
    try {
      const ok = await clickOnce();
      if (ok) return;
    } catch (e: any) {
      if (debug) console.log("[LI] ensureVertical iteration failed:", e?.message || e);
    }
    await page.waitForLoadState("networkidle", { timeout: 1500 }).catch(() => {});
  }

  // If still stuck on /all, force the vertical URL once
  const u = page.url();
  if (/\/search\/results\/all/i.test(u)) {
    const want = expectedLabel.test("People") ? "people" : "companies";
    const kw = (() => {
      try { return new URL(u).searchParams.get("keywords") || q || ""; } catch { return q || ""; }
    })();
    await forceGoToVertical(page, want as any, kw, debug);
  }
}
