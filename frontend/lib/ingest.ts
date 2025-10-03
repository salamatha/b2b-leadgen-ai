import { URL } from "url";

function parseArray(val?: string): string[] {
  if (!val) return [];
  try { return JSON.parse(val); } catch { /* fallthrough */ }
  return val.includes(",") ? val.split(",") : [val];
}

export function parseLinkedInURL(liUrl: string) {
  const u = new URL(liUrl);
  const qp = Object.fromEntries(u.searchParams.entries());

  return {
    root: u.pathname,
    companies: {
      companyHqGeo: parseArray(qp.companyHqGeo),
      geoUrn: parseArray(qp.geoUrn),
      industryCompanyVertical: parseArray(qp.industryCompanyVertical),
      companySize: parseArray(qp.companySize),
      hasJobs: parseArray(qp.hasJobs),
      network: parseArray(qp.network)
    },
    people: {
      geoUrn: parseArray(qp.geoUrn),
      currentCompany: parseArray(qp.currentCompany),
      pastCompany: parseArray(qp.pastCompany),
      industry: parseArray(qp.industry),
      network: parseArray(qp.network),
      profileLanguage: parseArray(qp.profileLanguage),
      firstName: qp.firstName ?? null,
      lastName: qp.lastName ?? null,
      titleFreeText: qp.titleFreeText ?? null,
      schoolFreetext: qp.schoolFreetext ?? null,
      activelyHiringForJobTitles: parseArray(qp.activelyHiringForJobTitles),
      openToVolunteer: parseArray(qp.openToVolunteer),
      company: qp.company ?? null
    },
    posts: {
      authorJobTitle: qp.authorJobTitle ?? null,
      contentType: qp.contentType ?? null,
      datePosted: qp.datePosted ?? null,
      fromMember: parseArray(qp.fromMember),
      geoUrn: parseArray(qp.geoUrn),
      postedBy: parseArray(qp.postedBy),
      sortBy: qp.sortBy ?? null
    },
    jobs: {
      geoId: qp.geoId ? [qp.geoId] : [],
      f_TPR: qp.f_TPR ? [qp.f_TPR] : [],
      f_E: qp.f_E ? [qp.f_E] : [],
      f_JT: qp.f_JT ? [qp.f_JT] : [],
      f_AL: qp.f_AL ? [qp.f_AL] : [],
      f_EA: qp.f_EA ? [qp.f_EA] : [],
      f_C: qp.f_C ? qp.f_C.split(",") : []
    },
    keywords: qp.keywords ?? null
  };
}

// Server-side helper: upsert facet mappings into DB (safe to import in API routes)
export async function ingestMapping(
  kind: 'location'|'industry'|'company'|'member',
  name: string,
  code: string,
  source = 'ingest'
) {
  const { upsertFacet, mirrorToJson } = await import('./facet_store');
  const facet = await upsertFacet(kind as any, name, code, source);
  // also mirror into JSON using uppercase placeholder key if possible
  const key = `${name.toUpperCase().replace(/\s+/g, '_')}_ID`;
  const bucket = kind === 'location' ? 'locations' : kind === 'industry' ? 'industries' : kind === 'company' ? 'companies' : 'members';
  mirrorToJson(bucket as any, key, code);
  return facet;
}


