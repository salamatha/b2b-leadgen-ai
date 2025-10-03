import pool from "./pgPool.ts";
const encArr = (v:string[]) => encodeURIComponent(JSON.stringify(v));

export async function resolveGeoCodesByNames(names: string[]): Promise<string[]> {
  if (!names?.length) return [];
  try {
    // Try the view first, fall back to direct table query
    const q = `select distinct code from vw_linkedin_geo_lookup where lower(name) = any($1)`;
    const { rows } = await pool.query(q, [names.map(n=>n.toLowerCase())]);
    const codes = rows.map(r=>String(r.code));
    if (codes.length > 0) return codes;
  } catch {
    // Fallback: query the LinkedInGeo table directly (actual schema)
    const q = `select distinct id as code from "LinkedInGeo" where lower(name) = any($1)`;
    const { rows } = await pool.query(q, [names.map(n=>n.toLowerCase())]);
    const codes = rows.map(r=>String(r.code));
    if (codes.length > 0) return codes;
  }
  
  // If no database records found, use known fallback codes
  const fallbackCodes: Record<string, string> = {
    'united arab emirates': '104305776',
    'uae': '104305776',
    'u.a.e': '104305776',
    'dubai uae': '104305776',
    'india': '102713980',
    'united states': '103644278',
    'usa': '103644278',
    'us': '103644278',
    'united kingdom': '101165590',
    'uk': '101165590'
  };
  
  const foundCodes: string[] = [];
  for (const name of names) {
    const lowerName = name.toLowerCase();
    if (fallbackCodes[lowerName]) {
      foundCodes.push(fallbackCodes[lowerName]);
    }
  }
  return foundCodes;
}

export async function resolveIndustryCodesByNames(names: string[]): Promise<string[]> {
  if (!names?.length) return [];
  try {
    // Try the view first, fall back to direct table query
    const q = `select distinct code from vw_linkedin_industry_lookup where lower(name) = any($1)`;
    const { rows } = await pool.query(q, [names.map(n=>n.toLowerCase())]);
    const codes = rows.map(r=>String(r.code));
    if (codes.length > 0) return codes;
  } catch {
    // Fallback: query the LinkedInFacetCache table directly (actual schema)
    const q = `select distinct code from "LinkedInFacetCache" where facet = 'industryCompanyVertical' and lower(name) = any($1)`;
    const { rows } = await pool.query(q, [names.map(n=>n.toLowerCase())]);
    const codes = rows.map(r=>String(r.code));
    if (codes.length > 0) return codes;
  }
  
  // If no database records found, use known fallback codes
  const fallbackCodes: Record<string, string> = {
    'it services & consulting': '96',
    'it services': '96',
    'it service': '96',
    'information technology & services': '96',
    'computer software': '4',
    'saas': '4',
    'software development': '4',
    'technology': '4',
    'fintech': '43',
    'financial services': '43',
    'banking': '43',
    'healthcare': '5',
    'medical devices': '5',
    'pharmaceuticals': '5',
    'education': '6',
    'e-learning': '6',
    'retail': '7',
    'e-commerce': '7',
    'manufacturing': '8',
    'automotive': '8',
    'real estate': '9',
    'construction': '9'
  };
  
  const foundCodes: string[] = [];
  for (const name of names) {
    const lowerName = name.toLowerCase();
    if (fallbackCodes[lowerName]) {
      foundCodes.push(fallbackCodes[lowerName]);
    }
  }
  return foundCodes;
}

export async function resolveTitlesToCanonical(titles: string[]): Promise<string[]> {
  if (!titles?.length) return [];
  try {
    // Try the view first, fall back to direct table query
    const q = `select distinct canonical from vw_linkedin_title_lookup where lower(name) = any($1)`;
    const { rows } = await pool.query(q, [titles.map(t=>t.toLowerCase())]);
    return rows.map(r=>String(r.canonical));
  } catch {
    // Fallback: query the table directly
    const q = `select distinct canonical from linkedin_title where lower(canonical) = any($1)`;
    const { rows } = await pool.query(q, [titles.map(t=>t.toLowerCase())]);
    return rows.map(r=>String(r.canonical));
  }
}

export async function buildCompaniesUrlWithDB(opts: {
  geoNames?: string[];
  industryNames?: string[];
  sizeBucket?: 'A'|'B'|'C'|'D'|'E'|'F'|'G'|'H';
  keywords?: string[];
  companyHints?: string[];
}) {
  const base = "https://www.linkedin.com/search/results/companies/?origin=FACETED_SEARCH";
  const parts: string[] = [];

  const geoCodes = await resolveGeoCodesByNames(opts.geoNames || []);
  if (geoCodes.length) parts.push(`companyHqGeo=${encArr(geoCodes)}`);

  if (opts.sizeBucket) parts.push(`companySize=${encArr([opts.sizeBucket])}`);

  const indCodes = await resolveIndustryCodesByNames(opts.industryNames || []);
  if (indCodes.length) parts.push(`industryCompanyVertical=${encArr(indCodes)}`);

  const kw = [...(opts.companyHints||[]), ...(opts.keywords||[])].join(" ").trim();
  if (kw) parts.push(`keywords=${encodeURIComponent(kw)}`);

  return `${base}&${parts.join("&")}`;
}

export async function buildPeopleUrlFromIds(opts: {
  companyIds: string[];
  titles?: string[];
  network?: 'F'|'S'|'O';
}) {
  const base = "https://www.linkedin.com/search/results/people/?origin=FACETED_SEARCH";
  const parts: string[] = [];
  if (opts.companyIds.length) parts.push(`currentCompany=${encArr(opts.companyIds)}`);
  const normalized = await resolveTitlesToCanonical(opts.titles || []);
  if (normalized.length) parts.push(`title=${encArr(normalized)}`);
  if (opts.network) parts.push(`network=${encArr([opts.network])}`);
  return `${base}&${parts.join("&")}`;
}

import { tryURL } from "./urlSafe.ts";

export async function learnFromLinkedInUrl(urlStr: string) {
  const url = tryURL(urlStr);
  if (!url) return null;
  
  const parseArr = (p:string) => {
    const raw = url.searchParams.get(p);
    if (!raw) return [];
    try { const a = JSON.parse(decodeURIComponent(raw)); return Array.isArray(a) ? a.map(String) : []; }
    catch { return []; }
  };
  const geoCodes = parseArr("companyHqGeo");
  const indCodes = parseArr("industryCompanyVertical");

  const client = await pool.connect();
  try {
    await client.query("begin");
    for (const code of geoCodes) {
      await client.query(
        `insert into linkedin_geo(code,name,kind) values ($1,$1,'other')
         on conflict (code) do nothing`, [code]
      );
    }
    for (const code of indCodes) {
      await client.query(
        `insert into linkedin_industry(code,name,source_label) values ($1,$1,$1)
         on conflict (code) do nothing`, [code]
      );
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
