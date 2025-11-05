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

async function sniff(url: string, statePath = "li-auth.json"): Promise<Found> {
  const browser = await chromium.launch();
  const context: BrowserContext = await browser.newContext({ storageState: statePath });
  const page = await context.newPage();

  const acc: Found = { locations: new Set(), industries: new Set(), companies: new Set(), members: new Set() };
  page.on("response", async (res: Response) => {
    try {
      const ct = res.headers()["content-type"] || "";
      const isData = /voyager|graphql|api/.test(res.url()) && /(json|text)/i.test(ct);
      if (!isData) return;
      const txt = await res.text();
      const f = extract(txt);
      f.locations.forEach(v => acc.locations.add(v));
      f.industries.forEach(v => acc.industries.add(v));
      f.companies.forEach(v => acc.companies.add(v));
      f.members.forEach(v => acc.members.add(v));
    } catch {}
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await context.close();
  await browser.close();
  return acc;
}

// Try multiple roots for robustness (Jobs very reliably exposes geoId in the URL)
export async function discoverCodes(term: string, want: "location" | "industry" | "company" | "member") {
  const urls: string[] = [];
  if (want === "location") {
    urls.push(`https://www.linkedin.com/jobs/search/?keywords=&location=${encodeURIComponent(term)}`);
    urls.push(`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(term)}&origin=GLOBAL_SEARCH_HEADER`);
  } else if (want === "industry") {
    urls.push(`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(term)}&origin=GLOBAL_SEARCH_HEADER`);
  } else if (want === "company") {
    urls.push(`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(term)}&origin=GLOBAL_SEARCH_HEADER`);
  } else {
    urls.push(`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(term)}&origin=GLOBAL_SEARCH_HEADER`);
  }

  const out: Found = { locations: new Set(), industries: new Set(), companies: new Set(), members: new Set() };
  for (const u of urls) {
    const f = await sniff(u);
    f.locations.forEach(v => out.locations.add(v));
    f.industries.forEach(v => out.industries.add(v));
    f.companies.forEach(v => out.companies.add(v));
    f.members.forEach(v => out.members.add(v));
  }
  return out;
}


