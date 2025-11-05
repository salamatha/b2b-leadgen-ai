import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const userId = (req.headers['x-user-id'] as string) || '';
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!v4.test(userId)) return res.status(401).json({ error: 'Unauthorized' });

    const { database } = await import("../../../lib/database");
    // Fetch user profile
    const result = await database.query(`SELECT id, email, name, created_at FROM users WHERE id = $1`, [userId]);
    if (!result.rows || result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const u = result.rows[0];
    return res.status(200).json({ user: { id: u.id, email: u.email, name: u.name, createdAt: u.created_at } });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Internal error' });
  }
}


