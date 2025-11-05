import type { NextApiRequest, NextApiResponse } from "next";
import { parseLinkedInURL, ingestMapping } from "../../../lib/ingest";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { url, pairs } = req.body as { url: string; pairs: Array<{ kind: 'location'|'industry'|'company'|'member'; name: string }>; };
    // pairs: [{ kind: "location", name: "Australia" }, { kind: "industry", name: "Information Technology & Services" }, ...]

    // Reject placeholder-only or invalid URLs early
    if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: "Invalid URL" });
    const parsed = parseLinkedInURL(url);
    const created: any[] = [];

    for (const p of (pairs || [])) {
      const { kind, name } = p;

      const code =
        (kind === 'location' && (
          parsed.companies.companyHqGeo[0] ||
          parsed.companies.geoUrn[0] ||
          parsed.people.geoUrn[0] ||
          parsed.posts.geoUrn[0] ||
          parsed.jobs.geoId[0]
        )) ||
        (kind === 'industry' && (
          parsed.companies.industryCompanyVertical[0] ||
          parsed.people.industry[0]
        )) ||
        (kind === 'company' && (
          parsed.people.currentCompany[0] ||
          parsed.people.pastCompany[0] ||
          parsed.jobs.f_C[0]
        )) ||
        (kind === 'member' && parsed.posts.fromMember[0]) ||
        null;

      if (code) {
        const facet = await ingestMapping(kind, name, String(code));
        created.push({ kind, name, code: facet.code });
      }
    }

    res.status(200).json({ parsed, created });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}


