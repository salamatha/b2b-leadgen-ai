import { chromium, BrowserContext, Response } from "playwright";

export type Found = {
  locations: Set<string>;
  industries: Set<string>;
  companies: Set<string>;
  members: Set<string>;
};

const add = (s: Set<string>, re: RegExp, t: string) => { for (const m of t.matchAll(re)) s.add(m[1]); };

function extract(txt: string): Found {
  const r: Found = { locations: new Set(), industries: new Set(), companies: new Set(), members: new Set() };
  add(r.locations,  /"geoUrn"\s*:\s*"(\d{6,})"/g, txt);
  add(r.locations,  /"geoId"\s*:\s*"?(\d{6,})"?/g, txt);
  add(r.industries, /"industryCompanyVertical"\s*:\s*\[?"?(\d{1,4})"?\]?/g, txt);
  add(r.industries, /"industry"\s*:\s*\[?"?(\d{1,4})"?\]?/g, txt);
  add(r.companies,  /"companyId"\s*:\s*"?(\d{3,12})"?/g, txt);
  add(r.companies,  /"entityUrn"\s*:\s*".*?company.*?:([0-9]+)"/g, txt);
  add(r.members,    /"entityUrn"\s*:\s*".*?:fs_miniProfile:(ACo[A-Za-z0-9_-]+)"/g, txt);
  add(r.members,    /"fromMember"\s*:\s*\["(ACo[A-Za-z0-9_-]+)"\]/g, txt);
  return r;
}

export async function discoverFacets(term: string, root: "companies"|"people"|"content"|"jobs" = "companies"): Promise<Found> {
  const browser = await chromium.launch();
  const context: BrowserContext = await browser.newContext({ storageState: "li-auth.json" });
  const page = await context.newPage();

  const acc: Found = { locations: new Set(), industries: new Set(), companies: new Set(), members: new Set() };

  page.on("response", async (res: Response) => {
    try {
      const url = res.url();
      const ct = res.headers()["content-type"] || "";
      if (!/voyager|graphql|api/.test(url) || !/(json|text)/i.test(ct)) return;
      const body = await res.text();
      const f = extract(body);
      f.locations.forEach(v => acc.locations.add(v));
      f.industries.forEach(v => acc.industries.add(v));
      f.companies.forEach(v => acc.companies.add(v));
      f.members.forEach(v => acc.members.add(v));
    } catch {}
  });

  const base =
    root === "companies" ? "https://www.linkedin.com/search/results/companies/" :
    root === "people"    ? "https://www.linkedin.com/search/results/people/" :
    root === "content"   ? "https://www.linkedin.com/search/results/content/" :
                            "https://www.linkedin.com/jobs/search/";
  const url = root === "jobs"
    ? `${base}?keywords=${encodeURIComponent(term)}`
    : `${base}?keywords=${encodeURIComponent(term)}&origin=GLOBAL_SEARCH_HEADER`;

  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(3000);

  await context.close();
  await browser.close();
  return acc;
}


