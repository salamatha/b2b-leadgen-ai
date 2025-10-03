import type { NextApiRequest, NextApiResponse } from 'next';

// Proxy API route for UI behavior endpoints
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method, query, body } = req;
  
  // Extract the sub-path from the query
  const subPath = Array.isArray(query.ui) ? query.ui.join('/') : query.ui || '';
  
  // Build the backend URL
  const backendUrl = `${process.env.BACKEND_URL || 'http://localhost:4000'}/api/ui/${subPath}`;
  
  try {
    const response = await fetch(backendUrl, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: method !== 'GET' ? JSON.stringify(body) : undefined,
    });

    const data = await response.json();
    
    res.status(response.status).json(data);
  } catch (error) {
    console.error('UI Behavior API proxy error:', error);
    res.status(500).json({ 
      ok: false, 
      error: 'Failed to connect to backend service' 
    });
  }
}
