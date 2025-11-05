// frontend/lib/planFacets.ts
export type AppliedFacets = { keywords: string[]; companyHqGeo: string[]; companySize: string[]; };

const arr = (x: any): string[] => (Array.isArray(x) ? x.map(String) : []);

function parseJsonArrayParam(v: string | null | undefined): string[] {
  if (!v) return [];
  try { return arr(JSON.parse(decodeURIComponent(v))); } catch { return []; }
}

export function facetsFromUrl(url?: string): AppliedFacets {
  if (!url) return { keywords: [], companyHqGeo: [], companySize: [] };
  try {
    const u = new URL(url);
    const qs = u.searchParams;
    const kw = (qs.get("keywords") || "").trim();
    return {
      keywords: kw ? kw.split(/\s+/).map(String) : [],
      companyHqGeo: parseJsonArrayParam(qs.get("companyHqGeo")),
      companySize: parseJsonArrayParam(qs.get("companySize")),
    };
  } catch { return { keywords: [], companyHqGeo: [], companySize: [] }; }
}

export function facetsFromAny(raw: any): AppliedFacets {
  const r = raw?.data ?? raw?.response ?? raw?.result ?? raw?.payload ?? raw ?? {};
  const fx = r?.facets ?? r?.filters ?? r?.filter ?? r?.selection
          ?? r?.data?.facets ?? r?.response?.facets ?? r?.result?.facets ?? r?.payload?.facets ?? {};
  const a  = fx?.applied ?? r?.applied ?? r?.data?.applied ?? r?.response?.applied ?? r?.result?.applied ?? r?.payload?.applied ?? {};
  const plan = r?.plan ?? {};
  let out: AppliedFacets = {
    keywords: arr(a.keywords ?? plan.keywords),
    companyHqGeo: arr(a.companyHqGeo),
    companySize: arr(a.companySize ?? plan.sizes),
  };
  if (out.keywords.length === 0 && out.companyHqGeo.length === 0 && out.companySize.length === 0) {
    const url = r?.constructedUrl ?? r?.data?.constructedUrl ?? r?.response?.constructedUrl ?? r?.result?.constructedUrl ?? r?.payload?.constructedUrl;
    const fromUrl = facetsFromUrl(url);
    if (fromUrl.keywords.length === 0 && Array.isArray(plan.keywords)) fromUrl.keywords = arr(plan.keywords);
    out = fromUrl;
  }
  return out;
}

export function summarize(raw: any) {
  const r = raw?.data ?? raw?.response ?? raw?.result ?? raw?.payload ?? raw ?? {};
  const applied = facetsFromAny(r);
  const url = r?.constructedUrl ?? r?.data?.constructedUrl ?? r?.response?.constructedUrl ?? r?.result?.constructedUrl ?? r?.payload?.constructedUrl;
  const appliedFacetCount = (applied.companyHqGeo?.length || 0) + (applied.companySize?.length || 0);
  const keywordsKeptCount = applied.keywords?.length || 0;
  return { applied, appliedFacetCount, keywordsKeptCount, url };
}
