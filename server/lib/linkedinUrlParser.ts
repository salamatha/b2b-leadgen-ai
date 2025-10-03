import { tryURL } from "./urlSafe.ts";

export type RootKind = "companies"|"people"|"jobs"|"posts";
export type ParsedFromUrl = {
  root: RootKind;
  facets: Record<string, string[]|string>;
};

function parseArrayParam(v: string | null): string[] {
  if (!v) return [];
  try {
    const d = decodeURIComponent(v);
    const arr = JSON.parse(d);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    // fallback: comma split
    return String(v).split(",").map(s=>s.trim()).filter(Boolean);
  }
}

export function parseLinkedInSearchUrl(raw?: string): ParsedFromUrl | null {
  try {
    const u = tryURL(raw);
    if (!u) return null;
    const p = u.searchParams;

    const path = u.pathname || "";
    let root: RootKind = "companies";
    if (/\/companies\//.test(path)) root = "companies";
    else if (/\/people\//.test(path)) root = "people";
    else if (/\/jobs\//.test(path)) root = "jobs";
    else if (/\/posts\//.test(path)) root = "posts";

    const facets: any = {};
    facets.keywords = p.get("keywords") || "";

    if (root === "companies") {
      facets.companyHqGeo = parseArrayParam(p.get("companyHqGeo"));                     // ["101452733"]
      facets.industryCompanyVertical = parseArrayParam(p.get("industryCompanyVertical"));// ["96",...]
      facets.companySize = parseArrayParam(p.get("companySize"));                        // ["C",...]
    } else if (root === "people") {
      facets.currentCompany = parseArrayParam(p.get("currentCompany"));
      facets.title = parseArrayParam(p.get("title"));
      const net = p.get("network");
      if (net) facets.network = parseArrayParam(net);
      // people often use geoUrn
      facets.geoUrn = parseArrayParam(p.get("geoUrn"));
    } else if (root === "jobs") {
      // jobs has varied params; support both
      facets.geo = parseArrayParam(p.get("geo"));
      const geoId = p.get("geoId"); if (geoId) facets.geo = [geoId];
      facets.jobFunction = parseArrayParam(p.get("jobFunction"));
      facets.seniority = parseArrayParam(p.get("seniority"));
      facets.industry = parseArrayParam(p.get("industry"));
    }
    return { root, facets };
  } catch {
    return null; // never throw on bad input
  }
}