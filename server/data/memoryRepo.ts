import prisma from "../db/prisma.ts";

type Prefs = {
  fav_geo_names?: string[];
  fav_geo_ids?: string[];
  fav_industry_codes?: string[];
  fav_sizes?: string[];            // A..H
  preferred_titles?: string[];     // e.g., CTO, CEO
  stopwords?: string[];            // optional per-user dynamic stoplist
};
type LexiconRow = { phrase: string; facet?: "location"|"industry"|"keyword"|"size"|"title"; value_name?: string };

export async function ensureAssistantTables() {
  // Preferences
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AssistUserPref" (
      user_id TEXT PRIMARY KEY,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  // Lexicon (per-user phrase normalizer)
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AssistLexicon" (
      user_id TEXT NOT NULL,
      phrase TEXT NOT NULL,
      facet TEXT NULL,
      value_name TEXT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, phrase)
    );
  `);
  // Lightweight history (optional, for auditing/learning)
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AssistHistory" (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      plan_json JSONB NOT NULL,
      url TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

export async function loadUserMemory(userId: string) {
  const prefRows = await prisma.$queryRawUnsafe<{data: any}[]>(
    `SELECT data FROM "AssistUserPref" WHERE user_id = $1 LIMIT 1`, userId
  );
  const prefs: Prefs = prefRows?.[0]?.data || {};
  const lexRows = await prisma.$queryRawUnsafe<LexiconRow[]>(
    `SELECT phrase, facet, value_name FROM "AssistLexicon" WHERE user_id = $1`, userId
  );
  return { prefs, lexicon: lexRows || [] };
}

export async function upsertUserPrefs(userId: string, patch: Prefs) {
  // Merge arrays uniquely inside JSONB
  const cur = (await loadUserMemory(userId)).prefs || {};
  const uniq = (a?: string[], b?: string[]) => Array.from(new Set([...(a||[]), ...(b||[])]));
  const merged: Prefs = {
    fav_geo_names: uniq(cur.fav_geo_names, patch.fav_geo_names),
    fav_geo_ids: uniq(cur.fav_geo_ids, patch.fav_geo_ids),
    fav_industry_codes: uniq(cur.fav_industry_codes, patch.fav_industry_codes),
    fav_sizes: uniq(cur.fav_sizes, patch.fav_sizes),
    preferred_titles: uniq(cur.preferred_titles, patch.preferred_titles),
    stopwords: uniq(cur.stopwords, patch.stopwords),
  };
  await prisma.$executeRawUnsafe(`
    INSERT INTO "AssistUserPref"(user_id, data, updated_at)
    VALUES ($1, $2::jsonb, now())
    ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now();
  `, userId, JSON.stringify(merged));
  return merged;
}

export async function upsertLexicon(userId: string, row: LexiconRow) {
  await prisma.$executeRawUnsafe(`
    INSERT INTO "AssistLexicon"(user_id, phrase, facet, value_name, updated_at)
    VALUES ($1, $2, $3, $4, now())
    ON CONFLICT (user_id, phrase) DO UPDATE SET facet=EXCLUDED.facet, value_name=EXCLUDED.value_name, updated_at=now();
  `, userId, row.phrase, row.facet || null, row.value_name || null);
}

export async function recordHistory(userId: string, threadId: string, planJson: any, url: string) {
  const id = Math.random().toString(36).slice(2) + "-" + Date.now();
  await prisma.$executeRawUnsafe(`
    INSERT INTO "AssistHistory"(id, user_id, thread_id, plan_json, url)
    VALUES ($1, $2, $3, $4::jsonb, $5)
  `, id, userId, threadId, JSON.stringify(planJson), url);
}
