import type { NextApiRequest, NextApiResponse } from 'next';

function setCors(res: NextApiResponse) {
  // Allow extension origin and localhost during development
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-user-id');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    // Preflight response
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST', 'OPTIONS']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    // Get user ID from header
    const userIdHeader = (req.headers['x-user-id'] as string) || '';
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userIdHeader);
    
    if (!isUuid) {
      return res.status(400).json({ error: 'x-user-id header (UUID) is required' });
    }

    const { storageState, sessionName, source } = req.body;
    
    if (!storageState || !storageState.cookies) {
      return res.status(400).json({ error: 'Storage state with cookies is required' });
    }

    console.log(`[SaveSession] Received ${storageState.cookies.length} cookies from ${source}`);

    // Save to database
    const { database } = await import('../../../lib/database');
    
    const result = await database.query(`
      INSERT INTO linkedin_sessions (user_id, session_name, email, storage_state, session_status, expires_at, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING id, session_name, session_status, created_at
    `, [
      userIdHeader,
      sessionName || `LinkedIn Session from ${source || 'extension'}`,
      null, // email can be null
      JSON.stringify(storageState),
      'active',
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    ]);

    const savedSession = result.rows[0];

    console.log(`[SaveSession] Session saved: ${savedSession.id} - ${savedSession.session_name}`);

    setCors(res);
    res.status(200).json({
      success: true,
      message: 'Session captured and saved successfully',
      sessionId: savedSession.id,
      sessionName: savedSession.session_name,
      status: savedSession.session_status,
      createdAt: savedSession.created_at
    });
  } catch (error: any) {
    console.error('[SaveSession] Error:', error);
    setCors(res);
    res.status(500).json({ error: error?.message || 'Internal server error' });
  }
}

