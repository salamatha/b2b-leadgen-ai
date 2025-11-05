// server/data/sessionRepo.ts
import prisma from "../db/prisma.ts";

/**
 * Auto-picks a session source:
 *  1) Prisma delegate "session" (if exists & has rows)
 *  2) Prisma delegate "linkedInSession" (if exists & has rows)
 *  3) RAW on schema.table (prefers public.sessions), with auto-discovered columns
 *
 * RAW supports tables with NO "active" column — we pick the latest row with storage.
 * NEW: Detect storage column type (json/jsonb) and CAST on insert.
 */

type Row = Record<string, any>;

const FORCED = (process.env.SESSION_DELEGATE || "").trim().toLowerCase();
const DEF_SCHEMA = process.env.SESSION_SCHEMA || "";
const DEF_TABLE = process.env.SESSION_TABLE || "sessions";
const DEF_ID = process.env.SESSION_ID_FIELD || "";
const DEF_ACTIVE = process.env.SESSION_ACTIVE_FIELD || "";
const DEF_STORAGE = process.env.SESSION_STORAGE_FIELD || "";

let chosen:
  | { kind: "delegate"; name: "session" | "linkedInSession"; idField: string; activeField?: string; storageField: string }
  | { kind: "raw"; schema: string; table: string; idField: string; activeField?: string; storageField: string; orderField: string; storageIsJson: boolean }
  | null = null;

function hasDelegate(name: "session" | "linkedInSession") {
  const anyp = prisma as any;
  return !!anyp?.[name]?.findMany;
}

async function pgListTables() {
  // @ts-ignore
  return prisma.$queryRawUnsafe<{ table_schema: string; table_name: string }[]>(
    `SELECT table_schema, table_name
     FROM information_schema.tables
     WHERE table_type='BASE TABLE'
     ORDER BY table_schema, table_name`
  );
}
async function pgListColumns(schema: string, table: string) {
  // @ts-ignore
  return prisma.$queryRawUnsafe<{ column_name: string; data_type: string; udt_name: string }[]>(
    `SELECT column_name, data_type, udt_name
     FROM information_schema.columns
     WHERE table_schema=$1 AND table_name=$2
     ORDER BY ordinal_position`,
    schema, table
  );
}
async function pgPrimaryKey(schema: string, table: string) {
  // @ts-ignore
  const r = await prisma.$queryRawUnsafe<{ column_name: string }[]>(
    `SELECT kcu.column_name
     FROM information_schema.table_constraints tc
     JOIN information_schema.key_column_usage kcu
       ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
     WHERE tc.constraint_type = 'PRIMARY KEY'
       AND tc.table_schema=$1 AND tc.table_name=$2
     LIMIT 1`,
    schema, table
  );
  return r?.[0]?.column_name || "";
}

function pickByCandidates(cols: string[], candidates: string[]) {
  const set = new Set(cols.map(c => c.toLowerCase()));
  for (const c of candidates) if (set.has(c.toLowerCase())) return c;
  for (const c of cols) {
    const lc = c.toLowerCase();
    if (candidates.some(k => lc.includes(k))) return c;
  }
  return "";
}

export async function initSessionRepo(): Promise<void> {
  // Forced delegate (Prisma)
  if (FORCED === "session" || FORCED === "linkedinSession" || FORCED === "linkedinsession") {
    const name = FORCED.toLowerCase().startsWith("linkedin") ? "linkedInSession" : "session";
    if (hasDelegate(name as any)) {
      chosen = {
        kind: "delegate",
        name: name as any,
        idField: DEF_ID || "id",
        activeField: DEF_ACTIVE || undefined,
        storageField: DEF_STORAGE || "storageState",
      };
      console.log(`[sessionRepo] using Prisma delegate "${name}" (forced)`);
      return;
    } else {
      console.warn(`[sessionRepo] forced delegate "${name}" not found; auto-detecting…`);
    }
  }

  // Prefer Prisma "session" if it has rows
  if (hasDelegate("session")) {
    try {
      // @ts-ignore
      const total = await prisma.session.count();
      if (total > 0) {
        chosen = {
          kind: "delegate",
          name: "session",
          idField: DEF_ID || "id",
          activeField: DEF_ACTIVE || undefined,
          storageField: DEF_STORAGE || "storageState",
        };
        console.log(`[sessionRepo] auto chose Prisma "session" (total=${total})`);
        return;
      }
    } catch {}
  }
  // Else Prisma "linkedInSession" if it has rows
  if (hasDelegate("linkedInSession")) {
    try {
      // @ts-ignore
      const total = await prisma.linkedInSession.count();
      if (total > 0) {
        chosen = {
          kind: "delegate",
          name: "linkedInSession",
          idField: DEF_ID || "id",
          activeField: DEF_ACTIVE || undefined,
          storageField: DEF_STORAGE || "storageState",
        };
        console.log(`[sessionRepo] auto chose Prisma "linkedInSession" (total=${total})`);
        return;
      }
    } catch {}
  }

  // RAW autodetect sessions (any schema; prefer public)
  let schema = DEF_SCHEMA;
  let table = DEF_TABLE;
  try {
    const all = await pgListTables();
    const matches = (all || []).filter(t => t.table_name.toLowerCase() === table.toLowerCase());
    if (matches.length) {
      const pick =
        (schema && matches.find(m => m.table_schema.toLowerCase() === schema.toLowerCase())) ||
        matches.find(m => m.table_schema.toLowerCase() === "public") ||
        matches[0];
      schema = pick!.table_schema;
      table  = pick!.table_name;
    } else {
      console.warn(`[sessionRepo] could not find table "${table}" in any schema; using env overrides if provided`);
    }
  } catch {
    console.warn(`[sessionRepo] table scan failed (non-Postgres DB?). Set SESSION_DELEGATE=session or provide SESSION_* vars.`);
  }

  // Discover columns (id/active/storage/order + type)
  const colRows = await pgListColumns(schema, table);
  const cols = colRows.map(c => c.column_name);
  const idField      = DEF_ID || (await pgPrimaryKey(schema, table)) || pickByCandidates(cols, ["id"]) || cols[0];
  const activeField  = (DEF_ACTIVE || pickByCandidates(cols, ["active","is_active","isActive","enabled"])) || undefined;
  const storageField = DEF_STORAGE || pickByCandidates(cols, ["cookies","storageState","storage_state","cookie","data","json","payload","session","session_json"]) || "cookies";
  const orderField   = pickByCandidates(cols, ["updatedAt","updated_at","modified_at","modifiedAt","createdAt","created_at","id"]) || idField;

  const storageCol = colRows.find(c => c.column_name === storageField);
  const storageIsJson = /json/i.test((storageCol?.udt_name || storageCol?.data_type || ""));

  chosen = { kind: "raw", schema, table, idField, activeField, storageField, orderField, storageIsJson };
  console.log(`[sessionRepo] RAW chosen ${schema}.${table} (id=${idField}, active=${activeField || "(none)"}, storage=${storageField}${storageIsJson ? ":json" : ""}, order=${orderField})`);
}

function ensure() {
  if (!chosen) throw new Error("sessionRepo not initialized; call initSessionRepo() at startup");
}

export function storageFieldName(): string {
  ensure();
  return chosen!.kind === "delegate" ? chosen!.storageField : chosen!.storageField;
}
export function chosenSource(): string {
  ensure();
  return chosen!.kind === "delegate" ? `delegate:${chosen!.name}` : `raw:${chosen!.schema}.${chosen!.table}`;
}

export const sessionRepo = {
  chosenSource,

  async countTotal(): Promise<number> {
    ensure();
    if (chosen!.kind === "delegate") {
      // @ts-ignore
      return prisma[chosen!.name].count();
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    // @ts-ignore
    const rows: any[] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "${r.schema}"."${r.table}"`);
    return rows?.[0]?.c ?? 0;
  },

  async countWithStorage(): Promise<number> {
    ensure();
    if (chosen!.kind === "delegate") {
      // @ts-ignore
      return prisma[chosen!.name].count({ where: { NOT: { [chosen!.storageField]: null } } });
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    // @ts-ignore
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*)::int AS c FROM "${r.schema}"."${r.table}" WHERE "${r.storageField}" IS NOT NULL`
    );
    return rows?.[0]?.c ?? 0;
  },

  async list(): Promise<Array<{ id: string; active: boolean; storageLen: number }>> {
    ensure();
    if (chosen!.kind === "delegate") {
      // @ts-ignore
      const rows: Row[] = await prisma[chosen!.name].findMany({ orderBy: { [chosen!.idField]: "desc" } });
      return rows.map(r => {
        const id = r[(chosen as any).idField];
        const active = chosen!.activeField ? !!r[(chosen as any).activeField!] : false;
        const storage = r[(chosen as any).storageField];
        return { id: String(id), active, storageLen: storage ? String(storage).length : 0 };
      });
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    // @ts-ignore
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT "${r.idField}" AS id, ${r.activeField ? `"${r.activeField}" AS active,` : ""} "${r.storageField}" AS storage
       FROM "${r.schema}"."${r.table}"
       ORDER BY "${r.orderField}" DESC NULLS LAST`
    );
    return rows.map(x => ({ id: String(x.id), active: !!x.active, storageLen: x.storage ? String(x.storage).length : 0 }));
  },

  async getActive(): Promise<Row | null> {
    ensure();
    if (chosen!.kind === "delegate") {
      if (chosen!.activeField) {
        // @ts-ignore
        return prisma[chosen!.name].findFirst({
          where: { [chosen!.activeField]: true, NOT: { [chosen!.storageField]: null } },
          orderBy: { [chosen!.idField]: "desc" }
        });
      }
      // No active field → latest with storage
      // @ts-ignore
      return prisma[chosen!.name].findFirst({
        where: { NOT: { [chosen!.storageField]: null } },
        orderBy: { [chosen!.idField]: "desc" }
      });
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    if (r.activeField) {
      // @ts-ignore
      const one: any[] = await prisma.$queryRawUnsafe(
        `SELECT * FROM "${r.schema}"."${r.table}"
         WHERE "${r.activeField}"=true AND "${r.storageField}" IS NOT NULL
         ORDER BY "${r.orderField}" DESC NULLS LAST
         LIMIT 1`
      );
      return one?.[0] || null;
    }
    // No active column → latest with storage
    // @ts-ignore
    const one: any[] = await prisma.$queryRawUnsafe(
      `SELECT * FROM "${r.schema}"."${r.table}"
       WHERE "${r.storageField}" IS NOT NULL
       ORDER BY "${r.orderField}" DESC NULLS LAST
       LIMIT 1`
    );
    return one?.[0] || null;
  },

  async getLatestWithStorage(): Promise<Row | null> {
    ensure();
    if (chosen!.kind === "delegate") {
      // @ts-ignore
      return prisma[chosen!.name].findFirst({
        where: { NOT: { [chosen!.storageField]: null } },
        orderBy: { [chosen!.idField]: "desc" }
      });
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    // @ts-ignore
    const one: any[] = await prisma.$queryRawUnsafe(
      `SELECT * FROM "${r.schema}"."${r.table}"
       WHERE "${r.storageField}" IS NOT NULL
       ORDER BY "${r.orderField}" DESC NULLS LAST
       LIMIT 1`
    );
    return one?.[0] || null;
  },

  async deactivateAll(): Promise<void> {
    ensure();
    if (chosen!.kind === "delegate") {
      if (!chosen!.activeField) return; // nothing to do
      // @ts-ignore
      await prisma[chosen!.name].updateMany({ data: { [chosen!.activeField]: false }, where: {} });
      return;
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    if (!r.activeField) return;
    // @ts-ignore
    await prisma.$executeRawUnsafe(`UPDATE "${r.schema}"."${r.table}" SET "${r.activeField}"=false`);
  },

  async activate(id: string): Promise<void> {
    ensure();
    if (chosen!.kind === "delegate") {
      if (!chosen!.activeField) return; // nothing to do
      // @ts-ignore
      await prisma[chosen!.name].update({ where: { [chosen!.idField]: id }, data: { [chosen!.activeField]: true } });
      return;
    }
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;
    if (!r.activeField) return;
    // @ts-ignore
    await prisma.$executeRawUnsafe(
      `UPDATE "${r.schema}"."${r.table}" SET "${r.activeField}"=true WHERE "${r.idField}"=$1`, id
    );
  },

  async createActive(storage: any): Promise<{ id: string }> {
    ensure();
    const storageStr = typeof storage === "string" ? storage : JSON.stringify(storage);

    if (chosen!.kind === "delegate") {
      // Prisma models: just create a row (or you can switch this to updateFirst like RAW if you want)
      // @ts-ignore
      const row = await prisma[chosen!.name].create({
        data: {
          ...(chosen!.activeField ? { [chosen!.activeField]: true } : {}),
          [chosen!.storageField]: storageStr
        }
      });
      // @ts-ignore
      const id = row[(chosen as any).idField];
      return { id: String(id) };
    }

    // ---- RAW: update latest row first (avoids NOT NULL failures), else insert ----
    const r = chosen as Extract<typeof chosen, {kind:"raw"}>;

    // 1) Try UPDATE latest row (the one we'll actually use)
    // @ts-ignore
    const latest: any[] = await prisma.$queryRawUnsafe(
      `SELECT "${r.idField}" AS id FROM "${r.schema}"."${r.table}"
       ORDER BY "${r.orderField}" DESC NULLS LAST
       LIMIT 1`
    );
    const latestId = latest?.[0]?.id;

    if (latestId) {
      // build SET clause with correct JSONB cast when needed
      const setStorage = r.storageIsJson
        ? `"${r.storageField}" = CAST($1 AS JSONB)`
        : `"${r.storageField}" = $1`;

      // if we have an active column, set it true; also bump updated_at if orderField looks like an updated column
      const sets: string[] = [setStorage];
      if (r.activeField) sets.push(`"${r.activeField}" = true`);
      if (/(updated_at|updatedat|modified_at|modifiedat)/i.test(r.orderField)) {
        sets.push(`"${r.orderField}" = NOW()`);
      }

      // @ts-ignore
      const upd: any[] = await prisma.$queryRawUnsafe(
        `UPDATE "${r.schema}"."${r.table}"
         SET ${sets.join(", ")}
         WHERE "${r.idField}" = $2
         RETURNING "${r.idField}" AS id`,
        storageStr,
        latestId
      );
      return { id: String(upd?.[0]?.id ?? latestId) };
    }

    // 2) No existing row → fall back to INSERT (may fail if other NOT NULL cols exist)
    const colList = `${r.activeField ? `"${r.activeField}", ` : ""}"${r.storageField}"`;
    const valList = `${r.activeField ? "true, " : ""}${r.storageIsJson ? "CAST($1 AS JSONB)" : "$1"}`;

    try {
      // @ts-ignore
      const ins: any[] = await prisma.$queryRawUnsafe(
        `INSERT INTO "${r.schema}"."${r.table}" (${colList})
         VALUES (${valList})
         RETURNING "${r.idField}" AS id`,
        storageStr
      );
      return { id: String(ins?.[0]?.id) };
    } catch (e: any) {
      // Translate common NOT NULL failures to a helpful error
      const msg = (e?.meta?.message || e?.message || "").toString();
      if (/23502/.test(msg) || /null value in column/i.test(msg)) {
        throw new Error(
          "Your sessions table has additional NOT NULL columns. Create a placeholder row in the UI first, then POST the cookies JSON again — we will update that latest row."
        );
      }
      throw e;
    }
  },
};

export function getStorageFieldName(): string {
  return storageFieldName();
}
