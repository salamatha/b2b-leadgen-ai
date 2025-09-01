// worker/src/linkedin/apiClient.ts
import { chromium, type Browser, type BrowserContext, type Page, type APIResponse } from "playwright";
import { getLinkedInSession } from "../../../db/linkedinSession.ts";

type Cookie = { name: string; value: string; domain?: string; path?: string; expires?: number; httpOnly?: boolean; secure?: boolean; sameSite?: "Lax"|"None"|"Strict" };
type StorageState = { cookies?: Cookie[]; origins?: any[] };

export class LinkedInSessionInvalid extends Error {
  code = "LINKEDIN_SESSION_INVALID";
  constructor(msg = "LinkedIn session invalid") { super(msg); this.name = "LinkedInSessionInvalid"; }
}

function normalizeStorage(raw: unknown): StorageState | null {
  if (!raw) return null;
  let obj: any = raw;
  if (typeof raw === "string") { try { obj = JSON.parse(raw); } catch { return null; } }
  if (obj && typeof obj === "object" && (obj.storage_state || obj.session_json)) {
    obj = obj.storage_state ?? obj.session_json;
  }
  const cookies: Cookie[] = Array.isArray(obj?.cookies) ? obj.cookies : [];
  if (!cookies.length) return null;
  // ensure domains
  for (const c of cookies) {
    if (!c.domain) c.domain = ".linkedin.com";
  }
  return { cookies, origins: Array.isArray(obj?.origins) ? obj.origins : [] };
}

function pickCsrfFromCookies(cookies: Cookie[]): string | null {
  const js = cookies.find(c => c.name === "JSESSIONID")?.value ?? "";
  // JSESSIONID often looks like: "ajax:123456..."
  const unquoted = js.replace(/^"+|"+$/g, "");
  return unquoted || null;
}

function buildVoyagerHeaders(csrfToken: string) {
  return {
    "accept": "application/vnd.linkedin.normalized+json+2.1",
    "x-restli-protocol-version": "2.0.0",
    "csrf-token": csrfToken, // must be like ajax:xxxxxxxx
    "x-li-lang": "en_US",
    "x-li-track": JSON.stringify({ clientVersion: "1.0.0", osName: "web", timezoneOffset: -330 }),
    "referer": "https://www.linkedin.com/",
  };
}

function delay(ms: number) { return new Promise(r => setTimeout(r, ms)); }

async function withBrowserContext<T>(userId: string, fn: (ctx: BrowserContext, page: Page) => Promise<T>): Promise<T> {
  const stored = await getLinkedInSession(userId);
  const storageState = normalizeStorage(stored);
  if (!storageState?.cookies?.length) throw new LinkedInSessionInvalid("No cookies in DB for this user");

  let browser: Browser | null = null;
  let ctx: BrowserContext | null = null;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-extensions",
        "--disable-gpu",
      ],
    });
    ctx = await browser.newContext({
      storageState,
      ignoreHTTPSErrors: true,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
      viewport: { width: 1366, height: 860 },
      locale: "en-US",
      timezoneId: "Asia/Kolkata",
    });

    // block heavy assets globally
    await ctx.route("**/*", (route) => {
      const t = route.request().resourceType();
      if (t === "image" || t === "font" || t === "media") return route.abort();
      route.continue();
    });

    const page = await ctx.newPage();
    // light warmup to ensure cookies are accepted
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
    const url = page.url();
    if (/\/uas\/login|\/checkpoint\//i.test(url)) throw new LinkedInSessionInvalid("Redirected to login/checkpoint");

    const result = await fn(ctx, page);
    await ctx.close().catch(() => {});
    await browser.close().catch(() => {});
    return result;
  } catch (e) {
    try { await ctx?.close(); } catch {}
    try { await browser?.close(); } catch {}
    throw e;
  }
}

type SearchOpts = { keywords: string; count?: number; start?: number; debug?: boolean };

export class LinkedInApi {
  private ctx: BrowserContext;
  private page: Page;
  private csrf: string;
  private debug: boolean;

  constructor(ctx: BrowserContext, page: Page, csrf: string, debug = false) {
    this.ctx = ctx;
    this.page = page;
    this.csrf = csrf;
    this.debug = debug;
  }

  static async init(userId: string, debug = false): Promise<LinkedInApi> {
    let api: LinkedInApi | null = null;
    await withBrowserContext(userId, async (ctx, page) => {
      const cookies = await ctx.cookies();
      const csrf = pickCsrfFromCookies(cookies);
      if (!csrf) throw new LinkedInSessionInvalid("JSESSIONID/CSRF missing");
      api = new LinkedInApi(ctx, page, csrf, debug);
      return null as any;
    });
    // ^ the above closes context; we don’t want that. So re-open a fresh one that we keep:
    return await withBrowserContext(userId, async (ctx, page) => {
      const csrf = pickCsrfFromCookies(await ctx.cookies());
      if (!csrf) throw new LinkedInSessionInvalid("JSESSIONID/CSRF missing");
      return new LinkedInApi(ctx, page, csrf, debug);
    });
  }

  private async request(pathAndQuery: string, tries = 5): Promise<any> {
    const headers = buildVoyagerHeaders(this.csrf);
    let lastErr: any;

    for (let i = 0; i < tries; i++) {
      try {
        const res: APIResponse = await this.ctx.request.get(`https://www.linkedin.com${pathAndQuery}`, {
          headers,
        });

        // Detect 302 / cookies cleared (Cloudflare/clear-site-data) or 401/403
        if (res.status() === 302) throw new LinkedInSessionInvalid("302 from Voyager (session likely invalid)");
        if (res.status() === 401 || res.status() === 403) throw new LinkedInSessionInvalid(`HTTP ${res.status()}`);

        if (res.status() === 429) {
          const backoff = 1000 * (i + 1) + Math.floor(Math.random() * 500);
          if (this.debug) console.log("[LI][API] 429; backoff", backoff);
          await delay(backoff);
          continue;
        }

        if (!res.ok()) throw new Error(`HTTP ${res.status()}`);

        // LinkedIn returns )]}'
        let text = await res.text();
        text = text.replace(/^\)\]\}'\s*/, "");
        return JSON.parse(text);
      } catch (e: any) {
        lastErr = e;
        if (e instanceof LinkedInSessionInvalid) throw e;
        const backoff = 800 * (i + 1) + Math.floor(Math.random() * 400);
        if (this.debug) console.log("[LI][API] error, retry in", backoff, e?.message || e);
        await delay(backoff);
      }
    }
    throw lastErr || new Error("LinkedIn API failed");
  }

  /** Company search via voyager search/blended with resultType=COMPANIES */
  async searchCompanies({ keywords, count = 25, start = 0 }: SearchOpts) {
    const q = encodeURIComponent(keywords.trim() || " ");
    const path = `/voyager/api/search/blended?q=all&origin=GLOBAL_SEARCH_HEADER&count=${count}&start=${start}&keywords=${q}&filters=List(resultType-%3ECOMPANIES)`;
    const json = await this.request(path);

    return extractCompanies(json);
  }

  /** People search via voyager search/blended with resultType=PEOPLE */
  async searchPeople({ keywords, count = 25, start = 0 }: SearchOpts) {
    const q = encodeURIComponent(keywords.trim() || " ");
    const path = `/voyager/api/search/blended?q=all&origin=GLOBAL_SEARCH_HEADER&count=${count}&start=${start}&keywords=${q}&filters=List(resultType-%3EPEOPLE)`;
    const json = await this.request(path);

    return extractPeople(json);
  }

  close() {
    // best-effort close
    this.ctx.close().catch(() => {});
  }
}

/* ---------------- parsing helpers (normalized+json 2.1) ---------------- */

function extractCompanies(json: any) {
  const out: Array<{ company: string; company_linkedin: string; urn?: string; universalName?: string }> = [];
  const included: any[] = json?.included || [];
  const byUrn: Record<string, any> = Object.create(null);
  for (const it of included) {
    if (it?.entityUrn) byUrn[it.entityUrn] = it;
  }

  // company entities have $type like "com.linkedin.voyager.organization.Company" or contain "organization"
  for (const it of included) {
    const t = it?.$type || "";
    if (!/organization|Company/i.test(t)) continue;

    const name = it?.name || it?.localizedName || "";
    const universal = it?.universalName || it?.vanityName || "";
    const urn = it?.entityUrn || "";

    let url = "";
    if (universal) url = `https://www.linkedin.com/company/${encodeURIComponent(universal)}`;
    else if (urn) {
      const idMatch = urn.match(/urn:li:fsd_company:(\d+)/) || urn.match(/urn:li:organization:(\d+)/);
      if (idMatch) url = `https://www.linkedin.com/company/${idMatch[1]}`;
    }

    if (name || url) out.push({ company: String(name || "").trim(), company_linkedin: url, urn, universalName: universal });
  }

  // de-dup
  const seen = new Set<string>();
  return out.filter(r => {
    const key = (r.company_linkedin || r.company || "").toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extractPeople(json: any) {
  const out: Array<{ name: string; title: string; linkedin_url: string; urn?: string; publicIdentifier?: string }> = [];
  const included: any[] = json?.included || [];

  for (const it of included) {
    const t = it?.$type || "";
    // profile mini or search hit
    if (!/ProfileMini|SearchProfile|MiniProfile|Member/i.test(t)) continue;

    const name = [it?.firstName, it?.lastName].filter(Boolean).join(" ") || it?.name || it?.publicIdentifier || "";
    const title = it?.occupation || it?.headline || "";
    const publicId = it?.publicIdentifier || "";
    const urn = it?.entityUrn || "";

    let url = "";
    if (publicId) url = `https://www.linkedin.com/in/${publicId}`;

    if (name || url || title) out.push({
      name: String(name || "").trim(),
      title: String(title || "").trim(),
      linkedin_url: url,
      urn,
      publicIdentifier: publicId,
    });
  }

  // de-dup
  const seen = new Set<string>();
  return out.filter(r => {
    const key = (r.linkedin_url || r.name + "|" + r.title).toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
