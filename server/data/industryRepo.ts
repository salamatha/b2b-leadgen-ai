import prisma from "../db/prisma.ts";

// Resolve industry NAMES → numeric codes from your facet cache table
export async function resolveIndustryCodes(names: string[]) {
  const codes = new Set<string>();
  const unresolved: string[] = [];
  for (const name of names || []) {
    const q = name.trim().toLowerCase();
    try {
      const rows = await prisma.$queryRawUnsafe<{code:string}[]>(
        `select code from "LinkedInFacetCache" where lower(kind)='industry' and lower(name)=lower($1) limit 1`, q
      );
      if (Array.isArray(rows) && rows[0]?.code) codes.add(String(rows[0].code));
      else unresolved.push(name);
    } catch { unresolved.push(name); }
  }
  return { codes: [...codes], unresolved };
}
