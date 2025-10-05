export type Facets = Record<string, string[]>;
export type BuilderState = { root: "companies"|"people"|"content"|"jobs"; facets: Facets; notes?: string[] };

// In-memory fallback for development
const sessionState = new Map<string, BuilderState>();

// Durable session store using Supabase (or Redis/Upstash)
async function getDurableState(sessionId: string): Promise<BuilderState | null> {
  try {
    // Try Supabase first
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) {
      console.warn('NEXT_PUBLIC_SUPABASE_URL not configured, using in-memory fallback');
      return sessionState.get(sessionId) || null;
    }
    
    const response = await fetch(`${supabaseUrl}/rest/v1/session_state`, {
      method: 'GET',
      headers: {
        'apikey': process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        'Authorization': `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        select: 'state',
        session_id: `eq.${sessionId}`
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      return data[0]?.state || null;
    }
  } catch (error) {
    console.warn('Durable state fetch failed, using in-memory fallback:', error);
  }
  
  // Fallback to in-memory
  return sessionState.get(sessionId) || null;
}

async function setDurableState(sessionId: string, state: BuilderState): Promise<void> {
  try {
    // Try Supabase first
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) {
      console.warn('NEXT_PUBLIC_SUPABASE_URL not configured, using in-memory fallback');
      sessionState.set(sessionId, state);
      return;
    }
    
    const response = await fetch(`${supabaseUrl}/rest/v1/session_state`, {
      method: 'POST',
      headers: {
        'apikey': process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        'Authorization': `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        session_id: sessionId,
        state: state,
        updated_at: new Date().toISOString()
      })
    });
    
    if (!response.ok) {
      throw new Error(`Supabase upsert failed: ${response.status}`);
    }
  } catch (error) {
    console.warn('Durable state save failed, using in-memory fallback:', error);
    // Fallback to in-memory
    sessionState.set(sessionId, state);
  }
}

export async function getState(sessionId: string): Promise<BuilderState | null> {
  try {
    // Try unified session manager first
    const state = await getDurableState(sessionId);
    if (state) return state;
    
    // Fallback to in-memory
    return sessionState.get(sessionId) || null;
  } catch (error) {
    console.warn('getState failed, using in-memory fallback:', error);
    return sessionState.get(sessionId) || null;
  }
}

export async function setState(sessionId: string, st: BuilderState): Promise<void> {
  try {
    // Try unified session manager first
    await setDurableState(sessionId, st);
    
    // Also update in-memory for immediate consistency
    sessionState.set(sessionId, st);
  } catch (error) {
    console.warn('setState failed, using in-memory fallback:', error);
    sessionState.set(sessionId, st);
  }
}


