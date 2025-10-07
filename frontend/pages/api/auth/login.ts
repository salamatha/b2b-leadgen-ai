import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const { email, password } = req.body || {};
    
    if (!email || !password) {
      return res.status(400).json({
        ok: false,
        error: 'Email and password are required'
      });
    }
    // Look up or create a real user row and return its UUID (users.id)
    const { database } = await import("../../../lib/database");
    // Ensure users table exists
    await database.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
    await database.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        name TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    // Upsert user by email; if schema enforces password_hash NOT NULL, include it
    let upsert;
    try {
      upsert = await database.query(
        `INSERT INTO users (email, name)
         VALUES ($1, $2)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id, email, name`,
        [email, 'Demo User']
      );
    } catch (e: any) {
      // Fallback for schemas with NOT NULL password_hash
      await database.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
      upsert = await database.query(
        `INSERT INTO users (email, name, password_hash)
         VALUES ($1, $2, crypt($3, gen_salt('bf')))
         ON CONFLICT (email) DO UPDATE SET name = COALESCE(EXCLUDED.name, users.name)
         RETURNING id, email, name`,
        [email, 'Demo User', password || 'changeme']
      );
    }
    const user = upsert.rows[0];

    res.json({
      ok: true,
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        name: user.name || 'Demo User'
      },
      token: 'demo-token-' + Date.now()
    });
  } catch (e: any) {
    console.error('Login error:', e);
    return res.status(500).json({ error: e?.message || 'Internal error' });
  }
}
