function enc(v: string){ return encodeURIComponent(v); }
function encArray(a: string[]){ return encodeURIComponent(JSON.stringify(a)); }

function buildKeywordString(keywords: string[]): string {
  // Check for Boolean operators or parentheses in keywords array
  // If any keyword contains OR/AND/parentheses, we need special handling
  const hasBooleanOps = keywords.some(kw => 
    /\bOR\b|\bAND\b|\(|\)/.test(kw)
  );
  
  if (hasBooleanOps) {
    // Return the complex Boolean expression from the STATE exactly as intended
    // This allows the prompt to control the exact Boolean logic
    return keywords.join(" ");
  }
  
  // Default behavior: show terms as-is (no automatic OR)
  return keywords.join(" ");
}

export function stateToUrl(root: string, f: Record<string, any>) {
  const base =
    root === "companies" ? "/search/results/companies/" :
    root === "people"    ? "/search/results/people/"    :
    root === "content"   ? "/search/results/content/"   :
                           "/jobs/search-results/";

  const params: string[] = [];
  if (Array.isArray(f.keywords) && f.keywords.length) {
    // Enhanced keyword handling for Boolean operators and parentheses
    let keywordString = buildKeywordString(f.keywords);
    params.push(`keywords=${enc(keywordString)}`);
  }

  // arrays - LinkedIn expects URL-encoded JSON arrays
  const arr = (k: string) => Array.isArray(f[k]) && f[k].length;
  if (arr("companyHqGeo"))            params.push(`companyHqGeo=${encArray(f.companyHqGeo)}`);
  if (arr("geoUrn"))                  params.push(`geoUrn=${encArray(f.geoUrn)}`);
  if (arr("industryCompanyVertical")) params.push(`industryCompanyVertical=${encArray(f.industryCompanyVertical)}`);
  if (arr("companySize"))             params.push(`companySize=${encArray(f.companySize)}`);
  if (arr("hasJobs"))                 params.push(`hasJobs=${encArray(f.hasJobs)}`);
  if (arr("network"))                 params.push(`network=${encArray(f.network)}`);
  if (arr("currentCompany"))          params.push(`currentCompany=${encArray(f.currentCompany)}`);
  if (arr("pastCompany"))             params.push(`pastCompany=${encArray(f.pastCompany)}`);
  if (arr("industry"))                params.push(`industry=${encArray(f.industry)}`);
  if (arr("profileLanguage"))         params.push(`profileLanguage=${encArray(f.profileLanguage)}`);
  if (arr("fromMember"))              params.push(`fromMember=${encArray(f.fromMember)}`);
  if (arr("postedBy"))                params.push(`postedBy=${encArray(f.postedBy)}`);
  if (arr("f_C"))                     params.push(`f_C=${encArray(f.f_C)}`); // Use encArray for consistency

  // scalars - LinkedIn expects plain string (no quotes, no brackets)
  const origin = f.origin === "GLOBAL_SEARCH_HEADER" ? "GLOBAL_SEARCH_HEADER" : "FACETED_SEARCH";
  params.push(`origin=${origin}`);

  const finalUrl = `https://www.linkedin.com${base}?${params.join("&")}`;
  console.log("url_build debug - facets:", f);
  console.log("url_build debug - params:", params);
  console.log("url_build debug - final URL:", finalUrl);
  return finalUrl;
}
