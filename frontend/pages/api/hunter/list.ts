import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }
  try {
    const userIdHeader = (req.headers['x-user-id'] as string) || '';
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userIdHeader);
    if (!isUuid) return res.status(400).json({ error: 'x-user-id header (UUID) is required' });

    const { database } = await import('../../../lib/database');
    const result = await database.query(
      `SELECT id, user_id, thread_id, title, selected_session_id, designation_titles, url, created_at, updated_at
       FROM hunter_forms
       WHERE user_id = $1
       ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST`,
      [userIdHeader]
    );
    return res.status(200).json({ success: true, forms: result.rows || [] });
  } catch (e: any) {
    console.error('List hunter forms failed:', e);
    return res.status(500).json({ error: e?.message || 'Internal error' });
  }
}


