import type { NextApiRequest, NextApiResponse } from "next";
import { discoverFacets } from "../../../../scripts/li_discover";
import { upsertFacet, mirrorToJson } from "../../../lib/facet_store";

function pick(kind: "location"|"industry"|"company"|"member", f:{locations:Set<string>,industries:Set<string>,companies:Set<string>,members:Set<string>}) {
  if (kind === "location") return [...f.locations][0] || null;
  if (kind === "industry") return [...f.industries][0] || null;
  if (kind === "company")  return [...f.companies][0] || null;
  if (kind === "member")   return [...f.members][0] || null;
  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.headers.authorization !== `Bearer ${process.env.ADMIN_TOKEN}`) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const { term, kind, root } = req.body as { term: string; kind: "location"|"industry"|"company"|"member"; root?: "companies"|"people"|"content"|"jobs" };
    if (!term || !kind) return res.status(400).json({ error: "term and kind required" });

    const found = await discoverFacets(term, root || (kind === "member" ? "people" : kind === "company" ? "companies" : "companies"));
    const code = pick(kind, found as any);
    if (!code) return res.status(404).json({ error: "No code discovered. Try a different root or term." });

    const facet = await upsertFacet(kind as any, term, code, "scrape");
    const key = `${term.toUpperCase().replace(/\s+/g, "_")}_ID`;
    const bucket = kind === "location" ? "locations" : kind === "industry" ? "industries" : kind === "company" ? "companies" : "members";
    mirrorToJson(bucket as any, key, code);

    res.status(200).json({ term, kind, code, key, stored: true });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}


