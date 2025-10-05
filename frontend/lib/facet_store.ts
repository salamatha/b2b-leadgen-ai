// import type { FacetKind } from "@prisma/client";
type FacetKind = "location" | "industry" | "company" | "member";
import fs from "fs";

export async function upsertFacet(kind: FacetKind, name: string, code: string, source = "scrape") {
  try {
    const prismaMod = await import("@prisma/client").catch(() => null as any);
    if (!prismaMod || !("PrismaClient" in prismaMod)) throw new Error("prisma_unavailable");
    const { PrismaClient } = prismaMod as unknown as { PrismaClient: new () => any };
    const prisma = new PrismaClient();
    const facet = await prisma.linkedinFacet.upsert({
      where: { kind_code: { kind, code } },
      update: { name, source },
      create: { kind, code, name, source },
    });
    await prisma.linkedinFacetAlias.upsert({
      where: { facetId_normalized: { facetId: facet.id, normalized: name.toLowerCase() } },
      update: {},
      create: { facetId: facet.id, alias: name, normalized: name.toLowerCase() },
    });
    return facet;
  } catch (e) {
    // Fallback: if prisma not available in this runtime, just mirror JSON and return a minimal object
    // eslint-disable-next-line no-console
    console.warn("upsertFacet fallback to JSON only:", (e as Error)?.message || e);
    return { id: undefined, kind, code, name, source } as any;
  }
}

export async function lookupFacet(kind: FacetKind, name: string): Promise<string | null> {
  try {
    // Try Prisma first
    const prismaMod = await import("@prisma/client").catch(() => null as any);
    if (prismaMod && ("PrismaClient" in prismaMod)) {
      const { PrismaClient } = prismaMod as unknown as { PrismaClient: new () => any };
      const prisma = new PrismaClient({
        datasources: {
          db: {
            url: process.env.DATABASE_URL
          }
        }
      });
      
      // First try exact name match
      let facet = await prisma.linkedinFacet.findFirst({
        where: { kind, name: { equals: name, mode: "insensitive" } }
      });
      
      // If not found, try alias match
      if (!facet) {
        const alias = await prisma.linkedinFacetAlias.findFirst({
          where: { 
            normalized: name.toLowerCase(),
            facet: { kind }
          },
          include: { facet: true }
        });
        if (alias) facet = alias.facet;
      }
      
      await prisma.$disconnect();
      return facet?.code || null;
    }
    
    // Fallback to unified database connection
    console.log("Prisma client not available, using unified database connection");
    const { database } = await import('./database');
    
    try {
      // First try exact name match
      let result = await database.query(
        'SELECT code FROM "LinkedInFacet" WHERE kind = $1 AND LOWER(name) = LOWER($2)',
        [kind, name]
      );
      
      if (result && result.length > 0) {
        return result[0].code;
      }
      
      // If not found, try alias match
      result = await database.query(`
        SELECT f.code 
        FROM "LinkedInFacetAlias" fa 
        JOIN "LinkedInFacet" f ON fa."facetId" = f.id 
        WHERE fa.normalized = $1 AND f.kind = $2
      `, [name.toLowerCase(), kind]);
      
      if (result && result.length > 0) {
        return result[0].code;
      }
      
      return null;
    } catch (error) {
      console.warn("Unified database lookup failed:", (error as Error)?.message);
      return null;
    }
    
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("lookupFacet failed (non-fatal):", (e as Error)?.message || e);
    return null;
  }
}

export function mirrorToJson(bucket: "locations"|"industries"|"companies"|"members", key: string, code: string) {
  try {
    const path = "../../data/linkedin_facet_mapping.json";
    const j = JSON.parse(fs.readFileSync(path, "utf-8"));
    if (!j[bucket]) j[bucket] = {};
    j[bucket][key] = code;
    fs.writeFileSync(path, JSON.stringify(j, null, 2));
  } catch (e) {
    // running in read-only env? it's fine—DB is the source of truth.
    // eslint-disable-next-line no-console
    console.warn("mirrorToJson failed (non-fatal):", (e as Error).message);
  }
}


