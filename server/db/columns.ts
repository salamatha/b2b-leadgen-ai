import prisma from "./prisma.ts";

const cache = new Map<string, Set<string>>();

export async function getColumns(table: string): Promise<Set<string>> {
  const key = table.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  
  try {
    // Try both quoted and unquoted table names
    let rows = await prisma.$queryRawUnsafe<Array<{ column_name: string }>>(
      `select column_name from information_schema.columns where table_schema='public' and table_name=$1`,
      table
    );
    
    // If no results, try lowercase
    if (!rows || rows.length === 0) {
      rows = await prisma.$queryRawUnsafe<Array<{ column_name: string }>>(
        `select column_name from information_schema.columns where table_schema='public' and lower(table_name)=lower($1)`,
        table
      );
    }
    
    const set = new Set((rows || []).map(r => r.column_name));
    cache.set(key, set);
    return set;
  } catch (e:any) {
    console.warn(`Failed to get columns for table "${table}":`, e.message);
    const emptySet = new Set<string>();
    cache.set(key, emptySet);
    return emptySet;
  }
}

export async function pickColumn(table: string, candidates: string[]): Promise<string | null> {
  const cols = await getColumns(table);
  for (const c of candidates) {
    if (cols.has(c)) return c;
    // common variants
    const alt = c.replace(/[A-Z]/g, m => `_${m.toLowerCase()}`); // camelCase -> snake_case
    if (cols.has(alt)) return alt;
  }
  return null;
}

export function qid(id: string): string {
  // double-quote an identifier; very light sanitizer
  return `"${id.replace(/"/g, '""')}"`;
}
