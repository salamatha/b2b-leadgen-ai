import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    // In production, derive from JWT/cookie/session. For now, trust x-user-id only if it's a valid UUID.
    const userIdHeader = (req.headers['x-user-id'] as string) || '';
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!v4.test(userIdHeader)) return res.status(401).json({ error: 'Unauthorized' });
    return res.status(200).json({ user: { id: userIdHeader } });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Internal error' });
  }
}


