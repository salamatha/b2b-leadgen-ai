import { BuilderState } from "./state";

export function stateToUrl(root: BuilderState["root"], facets: Record<string, string[]>): string {
  const base =
    root === "companies" ? "https://www.linkedin.com/search/results/companies/" :
    root === "people"    ? "https://www.linkedin.com/search/results/people/" :
    root === "content"   ? "https://www.linkedin.com/search/results/content/" :
                            "https://www.linkedin.com/jobs/search/";

  const params: string[] = [];
  const kw = (facets as any).keywords?.filter(Boolean) ?? [];
  if (kw.length) params.push(`keywords=${encodeURIComponent(kw.join(" "))}`);
  
  for (const [k, v] of Object.entries(facets)) {
    if (k === "keywords") continue;
    const value = JSON.stringify(v ?? []);
    // Don't URL-encode placeholders - let the sanitizer handle them
    params.push(`${k}=${value}`);
  }
  
  if (!facets.origin && root !== "jobs") {
    params.push("origin=FACETED_SEARCH");
  }
  
  return base + (params.length ? "?" + params.join("&") : "");
}

export function urlToState(url: string): BuilderState {
  const u = new URL(url);
  const root = ((): BuilderState["root"] => {
    if (u.pathname.includes("/companies/")) return "companies";
    if (u.pathname.includes("/people/"))    return "people";
    if (u.pathname.includes("/content/"))   return "content";
    return "jobs";
  })();

  const facets: Record<string, string[]> = {};
  const kw = (u.searchParams.get("keywords") || "").trim();
  facets.keywords = kw ? kw.split(/\s+/) : [];

  u.searchParams.forEach((val, key) => {
    if (key === "keywords") return;
    try {
      const parsed = JSON.parse(val);
      facets[key] = Array.isArray(parsed) ? parsed.map(String) : [String(parsed)];
    } catch {
      facets[key] = [val];
    }
  });

  return { root, facets };
}


