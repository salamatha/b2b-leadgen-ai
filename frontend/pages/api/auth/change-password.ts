import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const userId = (req.headers['x-user-id'] as string) || '';
    const { oldPassword, newPassword } = req.body || {};
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!v4.test(userId)) return res.status(401).json({ error: 'Unauthorized' });
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const { database } = await import("../../../lib/database");
    await database.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
    // Verify old password if it exists
    if (oldPassword) {
      const check = await database.query(
        `SELECT id FROM users WHERE id = $1 AND password_hash = crypt($2, password_hash)`,
        [userId, oldPassword]
      );
      if (!check.rows || check.rows.length === 0) {
        return res.status(400).json({ error: 'Current password is incorrect' });
      }
    }

    await database.query(
      `UPDATE users SET password_hash = crypt($2, gen_salt('bf')) WHERE id = $1`,
      [userId, newPassword]
    );

    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Internal error' });
  }
}


