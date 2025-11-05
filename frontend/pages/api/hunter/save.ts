import type { NextApiRequest, NextApiResponse } from "next";

type SavePayload = {
  threadId: string;
  selectedSessionId: string;
  designationTitles: string;
  currentUrl: string;
  title?: string;
  messages: Array<{ role: "user"|"assistant"; content: string; meta?: any }>;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const userIdHeader = (req.headers['x-user-id'] as string) || '';
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userIdHeader);
    if (!isUuid) return res.status(400).json({ error: 'x-user-id header (UUID) is required' });

    const body: SavePayload = req.body || ({} as any);
    const { threadId, selectedSessionId, designationTitles, currentUrl, title, messages } = body;

    if (!threadId) return res.status(400).json({ error: 'threadId is required' });

    const { database } = await import('../../../lib/database');

    // Ensure required extension, table, columns, and unique index exist
    await database.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
    await database.query(`
      CREATE TABLE IF NOT EXISTS hunter_forms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        thread_id TEXT NOT NULL,
        title TEXT,
        selected_session_id TEXT,
        designation_titles TEXT,
        url TEXT,
        conversation JSONB,
        form_data JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await database.query(`
      ALTER TABLE hunter_forms
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
    `);
    await database.query(`
      ALTER TABLE hunter_forms
      ADD COLUMN IF NOT EXISTS title TEXT;
    `);
    await database.query(`
      DO $$ BEGIN
        CREATE UNIQUE INDEX IF NOT EXISTS ux_hunter_forms_user_thread ON hunter_forms(user_id, thread_id);
      EXCEPTION WHEN others THEN NULL; END $$;
    `);

    // Validate required form fields
    if (!selectedSessionId) {
      return res.status(400).json({ error: 'LinkedIn Session is required' });
    }
    if (!currentUrl) {
      return res.status(400).json({ error: 'LinkedIn URL is required' });
    }
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const formData = {
      designationTitles,
      selectedSessionId,
      url: currentUrl,
    };

    const result = await database.query(
      `INSERT INTO hunter_forms (user_id, thread_id, title, selected_session_id, designation_titles, url, conversation, form_data)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (user_id, thread_id)
       DO UPDATE SET
         title = EXCLUDED.title,
         selected_session_id = EXCLUDED.selected_session_id,
         designation_titles = EXCLUDED.designation_titles,
         url = EXCLUDED.url,
         conversation = EXCLUDED.conversation,
         form_data = EXCLUDED.form_data,
         updated_at = now()
       RETURNING id, created_at, updated_at`,
      [userIdHeader, threadId, title.trim(), selectedSessionId || null, designationTitles || null, currentUrl || null, JSON.stringify(messages || []), JSON.stringify(formData)]
    );

    return res.status(200).json({ success: true, id: result.rows[0].id, createdAt: result.rows[0].created_at, updatedAt: result.rows[0].updated_at });
  } catch (e: any) {
    console.error('Save hunter form failed:', e);
    return res.status(500).json({ error: e?.message || 'Internal error' });
  }
}


