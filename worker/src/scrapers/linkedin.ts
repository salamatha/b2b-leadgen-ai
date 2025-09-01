// worker/src/scrapers/linkedin.ts
import type { Page } from "playwright";
import withLinkedIn, {
  runTopBarSearch,
  ensureVertical,
  maybeAcceptCookies,
} from "../utils/withLinkedIn.ts";

/* ───────────────────────── public types ───────────────────────── */
export type Vertical = "companies" | "people" | "jobs" | "posts";

/* ───────────────────────── selectors & helpers ───────────────────────── */

const RESULTS_SHELL_SEL = [
  // Classic / reusable results shells
  "[data-search-results-container]",
  ".search-results-container",
  ".reusable-search__result-container",
  ".search-results__list",
  "ul.reusable-search__entity-result-list",
  ".scaffold-finite-scroll",
  // New SERP shells
  "main.search-scaffold-v2",
  "[data-test-search-results]",
  "[data-test-search-results-list]",
  "[data-test-search-vertical-nav]",
  "[data-view-name='search-results']",
  "div.search-results-page",
  "section.search-results-container",
  // Generic main
  "main[role='main']",
  "div[role='main']",
];

const ITEM_SEL =
  "li.reusable-search__result-container, li.search-results__result-item, div.search-reusables__result-container, div.entity-result, [data-urn^='urn:li:fsd_entityResult']";

const CARD_SEL =
  "li.reusable-search__result-container, li.search-results__result-item, [data-urn^='urn:li:fsd_entityResult']";

const VERTICAL_LABEL: Record<Exclude<Vertical, "jobs" | "posts">, RegExp> = {
  companies: /Companies|Companies & Pages|Companies and Pages/i,
  people: /People/i,
};

function isSearchUrl(u: string) {
  return /linkedin\.com\/search\/results\//i.test(u);
}
function isHomeOrFeedUrl(u: string) {
  return /linkedin\.com\/(?:feed\/?$|$)/i.test(u);
}
function isLoginOrCheckpoint(u: string) {
  return /\/uas\/login|\/checkpoint\//i.test(u);
}
function isChromeErrorUrl(u: string) {
  return /^chrome-error:\/\//i.test(u) || /^about:blank$/i.test(u);
}

async function waitForResults(page: Page, timeout = 20000) {
  const url = page.url();

  const waitAny = (sels: string[], t: number) =>
    Promise.any(sels.map((s) => page.waitForSelector(s, { timeout: t })));

  try {
    // 1) ensure shell shows up
    await waitAny(
      ["meta[name='voyager-web/config/environment']", ...RESULTS_SHELL_SEL],
      Math.min(10000, timeout)
    );

    // 2) let hydration settle
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(400);

    // 3) prefer at least one visible row if possible
    try {
      await Promise.any(
        ITEM_SEL.split(",").map((s) => page.waitForSelector(s.trim(), { state: "visible", timeout: 6000 }))
      );
      return true;
    } catch {
      // Still ok for preview if shell is present
    }

    // If URL itself is a search page, accept
    const title = (await page.title().catch(() => "")) || "";
    if (isSearchUrl(url) || /search\s*\|\s*linkedin/i.test(title)) return true;

    // Small nudge + re-check
    await page.evaluate(() => window.scrollBy(0, 900)).catch(() => {});
    await page.waitForTimeout(400);
    const hasShell = await page.$(RESULTS_SHELL_SEL.join(","));
    if (isSearchUrl(url) && hasShell) return true;

    throw new Error("All promises were rejected");
  } catch (e) {
    if (isSearchUrl(url)) return true;
    throw e;
  }
}

async function openSearchUI(
  page: Page,
  vertical: "companies" | "people",
  keywords: string,
  debug = false
) {
  await page.goto("https://www.linkedin.com/", { waitUntil: "domcontentloaded" }).catch(() => {});
  await maybeAcceptCookies(page);
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});

  // If login/checkpoint → bail early
  if (/\/uas\/login|\/checkpoint\//i.test(page.url())) {
    throw new Error("Session invalid: redirected to login/checkpoint");
  }

  // pass vertical so the fallback can go directly to that tab
  await runTopBarSearch(page, keywords, debug, vertical);

  // After runTopBarSearch(...):
const u = page.url();
const isSearch = /linkedin\.com\/search\/results\//i.test(u);
const isChromeErr = /^chrome-error:\/\//i.test(u) || /^about:blank$/i.test(u);
const isLogin = /\/uas\/login|\/checkpoint\//i.test(u);

if (isLogin) throw new Error("Session invalid: redirected to login/checkpoint");

// If the fallback returned to /feed or we’re on chrome-error, do the “pure UI” path once
if (!isSearch || isChromeErr) {
  if (debug) console.log("[LI] not on SERP after search; retrying via feed+UI");
  await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await runTopBarSearch(page, keywords, debug, vertical);
}


  // wait for search shell/URL to be present BEFORE ensureVertical
  await Promise.race([
    page.waitForURL(/linkedin\.com\/search\/results\//, { timeout: 10000 }),
    page.waitForSelector(
      '[data-search-results-container], .reusable-search__result-container, .scaffold-finite-scroll, main.search-scaffold-v2',
      { timeout: 10000 }
    ),
  ]).catch(() => {});

  await ensureVertical(
    page,
    vertical === "people" ? /People/i : /Companies|Companies & Pages|Companies and Pages/i,
    debug,
    keywords
  );

  await Promise.race([
    page.waitForSelector(
      "[data-search-results-container], .reusable-search__result-container, .search-results__list, main.search-scaffold-v2, [data-test-search-results]",
      { timeout: 8000 }
    ),
    page.waitForURL(/linkedin\.com\/search\/results\//, { timeout: 8000 }),
  ]).catch(() => {});

  // nudge hydration
  await page.waitForLoadState("networkidle", { timeout: 2000 }).catch(() => {});
  await page.evaluate(() => window.scrollBy(0, 900)).catch(() => {});
  await page.waitForTimeout(600);

  

  // now the SERP should be stable enough to query
}


/* ───────────────────────── exported: meta preview ───────────────────────── */
export async function previewSearch(
  userId: string,
  urlOrQuery: string,
  vertical: "companies" | "people"
) {
  return withLinkedIn(
    userId,
    async (_ctx, page) => {
      const retryViaUI = async (keywords: string) => {
        await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
        await maybeAcceptCookies(page);
        await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        if (isLoginOrCheckpoint(page.url())) throw new Error("Session invalid: redirected to login/checkpoint");

        await runTopBarSearch(page, keywords || " ", false);
        await ensureVertical(
          page,
          vertical === "people" ? VERTICAL_LABEL.people : VERTICAL_LABEL.companies,
          false,
          keywords
        ).catch(() => {});
        await waitForResults(page, 12000).catch(() => {});
      };

      try {
        let keywords = "";
        if (/^https?:\/\//i.test(urlOrQuery)) {
          try { keywords = new URL(urlOrQuery).searchParams.get("keywords") || ""; } catch {}
        } else {
          keywords = String(urlOrQuery || "").trim();
        }

        // Try direct URL first (if a URL), else straight UI
        if (/^https?:\/\//i.test(urlOrQuery)) {
          try { await page.goto(urlOrQuery, { waitUntil: "domcontentloaded" }); } catch {}
          await maybeAcceptCookies(page);
          await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        } else {
          await retryViaUI(keywords);
        }

        const u1 = page.url();
        if (isChromeErrorUrl(u1) || isHomeOrFeedUrl(u1) || !isSearchUrl(u1)) {
          await retryViaUI(keywords);
        }
        if (isLoginOrCheckpoint(page.url())) throw new Error("Session invalid: redirected to login/checkpoint");

        await waitForResults(page, 12000).catch(() => {});
        if (isChromeErrorUrl(page.url())) {
          await retryViaUI(keywords);
          await waitForResults(page, 8000).catch(() => {});
          if (isChromeErrorUrl(page.url())) throw new Error("All promises were rejected");
        }

        const finalUrl = page.url();
        const title = await page.title().catch(() => "");
        const countHint = await page
          .$$eval(RESULTS_SHELL_SEL.join(","), (els) => els.length)
          .catch(() => 0);

        return { ok: true as const, vertical, finalUrl, title, countHint };
      } catch (err: any) {
        const title = await page.title().catch(() => "");
        const finalUrl = page.url();
        let htmlSnippet = "";
        try { htmlSnippet = (await page.content()).slice(0, 3000); } catch {}
        const msg = err?.message || String(err);
        throw new Error(`previewSearch failed: ${msg} | url=${finalUrl} | title=${title} | html[0..3000]=${htmlSnippet}`);
      }
    },
    { headless: true, timeoutMs: 70000 }
  );
}

/* ───────────────────────── exported: meta + snippet ───────────────────────── */
export async function scrapeLinkedInSearch(
  userId: string,
  queryOrUrl: string,
  vertical: Exclude<Vertical, "jobs" | "posts"> = "companies",
  debug = false
) {
  return withLinkedIn(
    userId,
    async (_ctx, page) => {
      try {
        let keywords = "";
        if (/^https?:\/\//i.test(queryOrUrl)) {
          try { keywords = new URL(queryOrUrl).searchParams.get("keywords") || ""; } catch {}
        }
        if (!keywords) keywords = String(queryOrUrl || "").trim() || " ";

        await openSearchUI(page, vertical, keywords, debug);

        const title = await page.title().catch(() => "");
        const finalUrl = page.url();
        const preview = await page.evaluate(() => document.body.innerText.slice(0, 1200)).catch(() => "");
        return { ok: true as const, title, finalUrl, preview };
      } catch (err: any) {
        const finalUrl = page.url();
        const title = await page.title().catch(() => "");
        let html = "";
        try { html = (await page.content()).slice(0, 3000); } catch {}
        const msg = err?.message || String(err);
        throw new Error(`scrapeLinkedInSearch failed: ${msg} | url=${finalUrl} | title=${title} | html[0..3000]=${html}`);
      }
    },
    { headless: true, timeoutMs: 70000, debug }
  );
}

/* ───────────────────────── exported: rows for preview table ───────────────────────── */
export async function scrapeEntities(
  userId: string,
  vertical: "companies" | "people",
  urlOrKeywords: string,
  opts?: { maxItems?: number; debug?: boolean }
) {
  const debug = !!opts?.debug;
  const maxItems = opts?.maxItems ?? (vertical === "people" ? 60 : 40);

  return withLinkedIn(
    userId,
    async (_ctx, page: Page) => {
      // Resolve keywords if a URL was passed
      let keywords = "";
      if (/^https?:\/\//i.test(urlOrKeywords)) {
        try { keywords = new URL(urlOrKeywords).searchParams.get("keywords") || ""; } catch {}
      } else {
        keywords = String(urlOrKeywords || "").trim();
      }
      if (!keywords) keywords = " ";

      // Open via UI (most robust)
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
      await maybeAcceptCookies(page);
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
      await runTopBarSearch(page, keywords, debug);
      await ensureVertical(
        page,
        vertical === "people" ? /People/i : /Companies|Companies & Pages|Companies and Pages/i,
        debug,
        keywords
      );

      // Wait for results shell if possible
      await page.waitForTimeout(500);
      await page
        .waitForSelector(
          "[data-search-results-container], .reusable-search__result-container, .search-results__list, main.search-scaffold-v2, [data-test-search-results]",
          { timeout: 12000 }
        )
        .catch(() => {});

      // Aggressive scroll to force hydration
      let stableTimes = 0;
      let lastH = -1;
      for (let i = 0; i < 30; i++) {
        const h = await page.evaluate(() => document.scrollingElement?.scrollHeight || document.body.scrollHeight);
        if (h === lastH) { stableTimes++; } else { stableTimes = 0; }
        lastH = h;
        await page.evaluate(() => window.scrollTo(0, document.scrollingElement?.scrollHeight || document.body.scrollHeight)).catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 1200 }).catch(() => {});
        await page.waitForTimeout(500);
        if (stableTimes >= 2) break;
      }

      // Normal card scraping
      if (vertical === "companies") {
        const items = await page.$$eval(CARD_SEL, (nodes) => {
          const out: any[] = [];
          for (const n of nodes) {
            const a = n.querySelector("a.app-aware-link, a[href*='company']") as HTMLAnchorElement | null;
            const name =
              (n.querySelector("span[aria-hidden='true']")?.textContent ||
                (n.querySelector(".entity-result__title-text") as HTMLElement | null)?.innerText ||
                (n.querySelector(".app-aware-link") as HTMLElement | null)?.innerText ||
                "")!
                .replace(/\s+/g, " ")
                .trim();
            const href = a?.href ? a.href.split("?")[0] : "";
            if (name || href) out.push({ company: name, company_linkedin: href });
          }
          return out;
        });
        if (items.length > 0) return items.slice(0, maxItems);
      } else {
        const items = await page.$$eval(CARD_SEL, (nodes) => {
          const out: any[] = [];
          for (const n of nodes) {
            const a = n.querySelector("a.app-aware-link, a[href*='/in/']") as HTMLAnchorElement | null;
            const name =
              (n.querySelector("span[aria-hidden='true']")?.textContent ||
                (n.querySelector(".entity-result__title-text") as HTMLElement | null)?.innerText ||
                "")!
                .replace(/\s+/g, " ")
                .trim();
            const title =
              ((n.querySelector(".entity-result__primary-subtitle") as HTMLElement | null)?.innerText ||
                (n.querySelector(".subline-level-1") as HTMLElement | null)?.innerText ||
                "")!
                .replace(/\s+/g, " ")
                .trim();
            const href = a?.href ? a.href.split("?")[0] : "";
            if (name || href || title) out.push({ name, title, linkedin_url: href });
          }
          return out;
        });
        if (items.length > 0) return items.slice(0, maxItems);
      }

      // Anchor-scan fallback (very tolerant to A/B shells)
      const anchorItems = await page.evaluate(
        ({ v, max }) => {
          const clean = (s: any) => (s || "").toString().replace(/\s+/g, " ").trim();
          const seen = new Set<string>();
          const out: any[] = [];
          const links = Array.from(document.querySelectorAll("a[href]")) as HTMLAnchorElement[];

          for (const a of links) {
            let href = a.getAttribute("href") || "";
            if (!href) continue;
            href = href.split("?")[0];

            if (v === "companies" && /linkedin\.com\/company\//i.test(href)) {
              const card = a.closest("li, .entity-result, .reusable-search__result-container, .search-reusables__result-container") || a;
              const name =
                clean(card.querySelector("span[aria-hidden='true']")?.textContent) ||
                clean((card.querySelector(".entity-result__title-text") as HTMLElement | null)?.innerText) ||
                clean(a.textContent) ||
                href.split("/").pop() ||
                "";
              const key = (href || name).toLowerCase();
              if (key && !seen.has(key)) {
                seen.add(key);
                out.push({ company: name, company_linkedin: href });
                if (out.length >= max) break;
              }
            }

            if (v === "people" && /linkedin\.com\/in\//i.test(href)) {
              const card = a.closest("li, .entity-result, .reusable-search__result-container, .search-reusables__result-container") || a;
              const name =
                clean(card.querySelector("span[aria-hidden='true']")?.textContent) ||
                clean((card.querySelector(".entity-result__title-text") as HTMLElement | null)?.innerText) ||
                clean(a.textContent) ||
                href.split("/").pop() ||
                "";
              const title =
                clean((card.querySelector(".entity-result__primary-subtitle") as HTMLElement | null)?.innerText) ||
                clean((card.querySelector(".subline-level-1") as HTMLElement | null)?.innerText) ||
                "";
              const key = (href || name + "|" + title).toLowerCase();
              if (key && !seen.has(key)) {
                seen.add(key);
                out.push({ name, title, linkedin_url: href });
                if (out.length >= max) break;
              }
            }
          }
          return out;
        },
        { v: vertical, max: maxItems }
      );

      return anchorItems.slice(0, maxItems);
    },
    { headless: true, timeoutMs: 70000, debug }
  );
}
