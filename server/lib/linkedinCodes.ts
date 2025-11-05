import { database } from "../../frontend/lib/database.ts";
const encArr = (v:string[]) => encodeURIComponent(JSON.stringify(v));

export async function resolveGeoCodesByNames(names: string[]): Promise<string[]> {
  if (!names?.length) return [];
  
  try {
    // Try unified database first
    const results = await Promise.all(
      names.map(async (name) => {
        const result = await database.query(
          'SELECT code FROM "LinkedInFacet" WHERE kind = $1 AND LOWER(name) = LOWER($2)',
          ['location', name]
        );
        return result.length > 0 ? result[0].code : null;
      })
    );
    
    const foundCodes = results.filter(Boolean) as string[];
    if (foundCodes.length > 0) {
      return foundCodes;
    }
  } catch (error) {
    console.warn('Database lookup failed, using fallback codes:', (error as Error)?.message);
  }
  
  // Fallback to hardcoded codes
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
    'uk': '101165590',
    'australia': '101452733',
    'singapore': '106808692',
    'saudi arabia': '105117694'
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
    // Try unified database first
    const results = await Promise.all(
      names.map(async (name) => {
        const result = await database.query(
          'SELECT code FROM "LinkedInFacet" WHERE kind = $1 AND LOWER(name) = LOWER($2)',
          ['industry', name]
        );
        return result.length > 0 ? result[0].code : null;
      })
    );
    
    const foundCodes = results.filter(Boolean) as string[];
    if (foundCodes.length > 0) {
      return foundCodes;
    }
  } catch (error) {
    console.warn('Database lookup failed, using fallback codes:', (error as Error)?.message);
  }
  
  // Fallback to hardcoded codes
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
  
  // Return titles as-is (database tables removed)
  return titles;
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
  
  // Database tables removed - no longer storing facet codes
  // This function is kept for API compatibility but does nothing
  return null;
}
