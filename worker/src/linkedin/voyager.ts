// worker/src/linkedin/voyager.ts
import { prisma } from "../../../db/prisma.ts";
import withLinkedIn from "../utils/withLinkedIn.ts";

/**
 * Voyager (PhantomBuster-style) client with:
 *  - Node fetch + retries
 *  - Browser fallback via Playwright if fetch fails (proxy/TLS/DNS)
 */

type Cookie = { name: string; value: string; domain?: string; path?: string };

type VoyagerResultRow =
  | {
      type: "company";
      name: string;
      company_linkedin?: string;
      website?: string | null;
      industry?: string | null;
      location?: string | null;
    }
  | {
      type: "person";
      name: string;
      title?: string | null;
      linkedin_url?: string;
      location?: string | null;
    };

export type { VoyagerResultRow };

/* ───────────── session helpers ───────────── */

async function getStorageStateObject(userId: string): Promise<any | null> {
  const row = await prisma.linkedin_sessions.findFirst({
    where: { user_id: userId },
    select: { storage_state: true },
  });
  return row?.storage_state ?? null;
}

function extractCookiesFromStorageState(state: any): Cookie[] {
  let obj = state;
  if (obj?.storage_state) obj = obj.storage_state;
  if (obj?.session_json) obj = obj.session_json;
  const cookies = Array.isArray(obj?.cookies) ? obj.cookies : [];
  return cookies.filter((c: any) => c && c.name && c.value);
}

function findCookie(cookies: Cookie[], name: string) {
  return cookies.find((c) => c.name === name);
}

/* ───────────── headers & urls ───────────── */

function voyagerHeaders(li_at: string, jsessionId: string) {
  const csrf = jsessionId.replace(/^"|"$/g, "");
  return {
    accept: "application/vnd.linkedin.normalized+json+2.1",
    "x-restli-protocol-version": "2.0.0",
    "csrf-token": csrf,
    "x-li-lang": "en_US",
    "x-li-track": '{"clientVersion":"1.0.0","osName":"web"}',
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36",
    cookie: `li_at=${li_at}; JSESSIONID=${jsessionId};`,
    referer: "https://www.linkedin.com/",
  } as Record<string, string>;
}

export function buildLinkedInSearchUrl(
  intent: "companies" | "people",
  query: string,
  location?: string
) {
  const kw = encodeURIComponent([query, location].filter(Boolean).join(" ").trim());
  const path = intent === "people" ? "people" : "companies";
  return `https://www.linkedin.com/search/results/${path}/?keywords=${kw}`;
}

function blendedEndpoint(params: {
  keywords: string;
  resultType: "PEOPLE" | "COMPANIES";
  count?: number;
  start?: number;
}) {
  const u = new URL("https://www.linkedin.com/voyager/api/search/blended");
  u.searchParams.set("q", "all");
  u.searchParams.set("keywords", params.keywords);
  u.searchParams.set("origin", "GLOBAL_SEARCH_HEADER");
  u.searchParams.set("count", String(params.count ?? 25));
  if (params.start) u.searchParams.set("start", String(params.start));
  u.searchParams.set("filters", `List(resultType->${params.resultType})`);
  return u.toString();
}

/* ───────────── utilities ───────────── */

function text(v: any): string | undefined {
  if (typeof v === "string") return v.trim();
  return undefined;
}
function get<T = any>(obj: any, path: string[], fallback?: any): T | undefined {
  let cur = obj;
  for (const p of path) {
    if (!cur || typeof cur !== "object") return fallback;
    cur = cur[p];
  }
  return (cur as T) ?? fallback;
}

/* ───────────── parsers ───────────── */

function parsePeopleFromBlended(json: any): VoyagerResultRow[] {
  const rows: VoyagerResultRow[] = [];
  const included = Array.isArray(json?.included) ? json.included : [];

  for (const it of included) {
    const type = String(it?.["$type"] || "");
    if (!/SearchProfile/i.test(type)) continue;

    const first =
      text(get(it, ["firstName"])) || text(get(it, ["profile", "firstName"])) || "";
    const last =
      text(get(it, ["lastName"])) || text(get(it, ["profile", "lastName"])) || "";
    const name = [first, last].filter(Boolean).join(" ").trim();
    if (!name) continue;

    const title =
      text(get(it, ["headline"])) ||
      text(get(it, ["occupation"])) ||
      text(get(it, ["profile", "headline"])) ||
      null;

    const publicId =
      text(get(it, ["publicIdentifier"])) ||
      text(get(it, ["profile", "publicIdentifier"])) ||
      undefined;

    const loc =
      text(get(it, ["location"])) ||
      text(get(it, ["locationName"])) ||
      text(get(it, ["profile", "locationName"])) ||
      null;

    const linkedin_url = publicId ? `https://www.linkedin.com/in/${publicId}/` : undefined;

    rows.push({ type: "person", name, title, linkedin_url, location: loc });
  }
  return rows;
}

function parseCompaniesFromBlended(json: any): VoyagerResultRow[] {
  const rows: VoyagerResultRow[] = [];
  const included = Array.isArray(json?.included) ? json.included : [];

  for (const it of included) {
    const type = String(it?.["$type"] || "");
    if (!/SearchCompany/i.test(type)) continue;

    const name =
      text(get(it, ["name"])) ||
      text(get(it, ["companyResolutionResult", "name"])) ||
      text(get(it, ["company", "name"])) ||
      "";
    if (!name) continue;

    const publicId =
      text(get(it, ["companyResolutionResult", "universalName"])) ||
      text(get(it, ["company", "universalName"])) ||
      text(get(it, ["universalName"])) ||
      undefined;

    const website =
      text(get(it, ["companyResolutionResult", "websiteUrl"])) ||
      text(get(it, ["websiteUrl"])) ||
      null;

    const industry =
      text(get(it, ["companyResolutionResult", "industries", "0"])) ||
      text(get(it, ["industries", "0"])) ||
      null;

    const loc =
      text(get(it, ["headquarter", "city"])) ||
      text(get(it, ["headquarter", "geographicArea"])) ||
      null;

    const company_linkedin = publicId
      ? `https://www.linkedin.com/company/${publicId}/`
      : undefined;

    rows.push({ type: "company", name, company_linkedin, website, industry, location: loc });
  }
  return rows;
}

/* ───────────── core GET with fallback ───────────── */

async function nodeFetchJSON<T>(url: string, headers: Record<string, string>, retries = 2): Promise<T> {
  let lastErr: any;
  for (let i = 0; i <= retries; i++) {
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(url, { headers: headers as any, signal: ctrl.signal });
      const text = await res.text();
      clearTimeout(to);

      if (!res.ok) {
        if (text.startsWith("<!DOCTYPE") || text.startsWith("<html")) {
          throw new Error(`LinkedIn HTML error (likely session expired)`);
        }
        throw new Error(`LinkedIn error ${res.status}: ${text.slice(0, 200)}`);
      }

      try {
        return JSON.parse(text) as T;
      } catch {
        const safe = text.replace(/^[)]}'\n]+/, "");
        return JSON.parse(safe) as T;
      }
    } catch (e: any) {
      lastErr = e;
      // Only retry on transient errors
      if (/abort|timeout|ECONNRESET|ENOTFOUND|fetch failed|network/i.test(String(e?.message || ""))) {
        await new Promise(r => setTimeout(r, 500 * (i + 1)));
        continue;
      }
      break;
    }
  }
  throw lastErr;
}

async function browserFetchJSON<T>(userId: string, url: string, csrfToken: string): Promise<T> {
  return withLinkedIn(
    userId,
    async (ctx /* BrowserContext */, page) => {
      // Ensure we’re on linkedin.com origin (stabilizes cookies, avoids CSP oddities)
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});

      // Use the context-level request client: it reuses the same cookie jar as the page/context
      const res = await ctx.request.get(url, {
        headers: {
          accept: "application/vnd.linkedin.normalized+json+2.1",
          "x-restli-protocol-version": "2.0.0",
          "csrf-token": csrfToken.replace(/^"|"$/g, ""),
          "x-li-lang": "en_US",
          referer: "https://www.linkedin.com/",
        },
        timeout: 15000,
      });

      const bodyText = await res.text();

      if (!res.ok()) {
        if (bodyText.startsWith("<!DOCTYPE") || bodyText.startsWith("<html")) {
          throw new Error(`LinkedIn HTML error (likely session expired)`);
        }
        throw new Error(`HTTP ${res.status()}: ${bodyText.slice(0, 200)}`);
      }

      try {
        return JSON.parse(bodyText) as T;
      } catch {
        const safe = bodyText.replace(/^[)]}'\n]+/, "");
        return JSON.parse(safe) as T;
      }
    },
    { headless: true, timeoutMs: 45000 }
  );
}


async function voyagerGET<T>(userId: string, url: string): Promise<T> {
  const state = await getStorageStateObject(userId);
  if (!state) throw new Error("No LinkedIn session stored");

  // Ensure absolute URL (context.request requires it)
  const absoluteUrl = url.startsWith("http")
    ? url
    : `https://www.linkedin.com${url.startsWith("/") ? "" : "/"}${url}`;

  const cookies = extractCookiesFromStorageState(state);
  const li = findCookie(cookies, "li_at");
  const js = findCookie(cookies, "JSESSIONID");
  if (!li?.value || !js?.value) throw new Error("Missing li_at or JSESSIONID cookies in session");

  const headers = voyagerHeaders(li.value, js.value);

  // 1) Try Node fetch with retries
  try {
    return await nodeFetchJSON<T>(absoluteUrl, headers);
  } catch (eNode: any) {
    // 2) Fallback inside the logged-in browser context
    try {
      return await browserFetchJSON<T>(userId, absoluteUrl, headers["csrf-token"]);
    } catch (eBrowser: any) {
      throw new Error(
        `Voyager fetch failed. NodeError="${String(eNode?.message || eNode)}" ` +
        `BrowserError="${String(eBrowser?.message || eBrowser)}"`
      );
    }
  }
}


/* ───────────── public search helpers ───────────── */

export async function voyagerSearchPeople(
  userId: string,
  keywords: string,
  opts?: { count?: number }
): Promise<VoyagerResultRow[]> {
  const url = blendedEndpoint({
    keywords,
    resultType: "PEOPLE",
    count: Math.min(opts?.count ?? 25, 49),
  });
  const json = await voyagerGET<any>(userId, url);
  return parsePeopleFromBlended(json);
}

export async function voyagerSearchCompanies(
  userId: string,
  keywords: string,
  opts?: { count?: number }
): Promise<VoyagerResultRow[]> {
  const url = blendedEndpoint({
    keywords,
    resultType: "COMPANIES",
    count: Math.min(opts?.count ?? 25, 49),
  });
  const json = await voyagerGET<any>(userId, url);
  return parseCompaniesFromBlended(json);
}

export async function voyagerSearch(
  userId: string,
  intent: "companies" | "people",
  query: string,
  location?: string,
  opts?: { count?: number }
): Promise<{ url: string; rows: VoyagerResultRow[] }> {
  const keywords = [query, location].filter(Boolean).join(" ").trim();
  const url = buildLinkedInSearchUrl(intent, query, location);
  const rows =
    intent === "people"
      ? await voyagerSearchPeople(userId, keywords, opts)
      : await voyagerSearchCompanies(userId, keywords, opts);
  return { url, rows };
}
