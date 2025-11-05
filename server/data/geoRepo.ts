import prisma from "../db/prisma.ts";

export async function resolveGeoIds(names: string[]) {
  const out: { name:string; geoId?:string }[] = [];
  for (const n of names || []) {
    try {
      const row = await prisma.$queryRawUnsafe<{geo_id:string}[]>(
        `select geo_id from "LinkedInGeo" where lower(name)=lower($1) limit 1`, n.trim()
      );
      if (Array.isArray(row) && row[0]?.geo_id) out.push({ name:n, geoId:String(row[0].geo_id) });
      else out.push({ name:n });
    } catch { out.push({ name:n }); }
  }
  return out;
}