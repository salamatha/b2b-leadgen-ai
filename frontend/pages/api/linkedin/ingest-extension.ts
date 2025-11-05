import type { NextApiRequest, NextApiResponse } from "next";
import { parseLinkedInURL, ingestMapping } from "../../../lib/ingest";

function unauthorized(res: NextApiResponse) {
  return res.status(401).json({ error: "Unauthorized" });
}

function normalizeText(t?: string | null) {
  return (t || "").normalize().trim();
}

// Try to extract numeric IDs from LinkedIn URLs (companies, filters, etc.)
function extractCodesFromUrl(u: string) {
  const parsed = parseLinkedInURL(u); // your robust parser
  const found: {
    locations: string[];
    industries: string[];
    companies: string[];
    members: string[];
  } = { locations: [], industries: [], companies: [], members: [] };

  // Locations
  const locs = [
    ...(parsed.companies?.companyHqGeo || []),
    ...(parsed.companies?.geoUrn || []),
    ...(parsed.people?.geoUrn || []),
    ...(parsed.posts?.geoUrn || []),
  ];
  if (parsed.jobs?.geoId?.[0]) locs.push(parsed.jobs.geoId[0]);
  found.locations.push(...locs.filter(Boolean));

  // Industries
  const inds = [
    ...(parsed.companies?.industryCompanyVertical || []),
    ...(parsed.people?.industry || [])
  ];
  found.industries.push(...inds.filter(Boolean));

  // Companies
  const comps = [
    ...(parsed.people?.currentCompany || []),
    ...(parsed.people?.pastCompany || []),
    ...(parsed.jobs?.f_C || [])
  ];
  found.companies.push(...comps.filter(Boolean));

  // Members (posts.fromMember)
  found.members.push(...(parsed.posts?.fromMember || []));

  return found;
}

// Try to pull a company numeric ID from a company page URL like /company/<slug|id>/
function maybeCompanyIdFromCompanyUrl(u: string) {
  try {
    const url = new URL(u);
    if (!url.pathname.startsWith("/company/")) return null;
    // company/123456 or company/foo/
    const seg = url.pathname.split("/").filter(Boolean)[1];
    return /^\d+$/.test(seg) ? seg : null;
  } catch { return null; }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Auth: simple shared secret so the extension can post safely
  const tok = req.headers["x-extension-token"];
  if (!tok || tok !== process.env.EXTENSION_SHARED_SECRET) return unauthorized(res);

  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { pageUrl, root, items } = req.body || {};
  if (!pageUrl || !items || !Array.isArray(items)) {
    return res.status(400).json({ error: "Invalid payload" });
  }

  // 1) Extract any facet codes already present in the page URL
  const codes = extractCodesFromUrl(pageUrl);

  // Learn known codes straight away
  const learned: { locations: string[]; industries: string[]; companies: string[]; members: string[] } =
    { locations: [], industries: [], companies: [], members: [] };

  // Upsert helpers with safe defaults
  async function upsertKind(kind: "location" | "industry" | "company" | "member", code: string, name?: string) {
    try {
      await ingestMapping(kind, name || code, String(code), "extension");
      return true;
    } catch {
      return false;
    }
  }

  for (const c of new Set(codes.locations)) if (await upsertKind("location", c)) learned.locations.push(c);
  for (const c of new Set(codes.industries)) if (await upsertKind("industry", c)) learned.industries.push(c);
  for (const c of new Set(codes.companies))  if (await upsertKind("company", c))  learned.companies.push(c);
  for (const c of new Set(codes.members))    if (await upsertKind("member", c))   learned.members.push(c);

  // 2) For each scraped item, try to learn company IDs from company pages directly
  const scraped = Array.isArray(items) ? items : [];
  const companyIdsFromItems: string[] = [];
  for (const it of scraped) {
    if (it?.kind === "company" && it?.url) {
      const id = maybeCompanyIdFromCompanyUrl(it.url);
      if (id) {
        const ok = await upsertKind("company", id, normalizeText(it.name));
        if (ok) companyIdsFromItems.push(id);
      }
    }
  }

  return res.status(200).json({
    ok: true,
    root: root || "unknown",
    pageUrl,
    learned,
    companyIdsFromItems,
    totalItems: scraped.length
  });
}

