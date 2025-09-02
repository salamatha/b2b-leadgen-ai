import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export interface LinkedInSession {
  id: string;
  name: string;
  email?: string;
  storage_state: any;
  is_active: boolean;
  created_at: Date;
  last_used_at?: Date;
}

export async function getSessionById(sessionId: string): Promise<LinkedInSession | null> {
  try {
    const session = await prisma.linkedin_sessions.findUnique({
      where: { 
        id: sessionId,
        is_active: true 
      }
    });
    
    return session;
  } catch (error) {
    console.error("Error fetching session:", error);
    return null;
  }
}

export async function getUserSessions(userId: string): Promise<LinkedInSession[]> {
  try {
    const sessions = await prisma.linkedin_sessions.findMany({
      where: { 
        user_id: userId,
        is_active: true 
      },
      orderBy: { last_used_at: 'desc' }
    });
    
    return sessions;
  } catch (error) {
    console.error("Error fetching user sessions:", error);
    return [];
  }
}

export async function updateSessionLastUsed(sessionId: string): Promise<void> {
  try {
    await prisma.linkedin_sessions.update({
      where: { id: sessionId },
      data: { last_used_at: new Date() }
    });
  } catch (error) {
    console.error("Error updating session last used:", error);
  }
}

export async function withLinkedInSession<T>(
  sessionId: string,
  fn: (ctx: any, page: any) => Promise<T>,
  opts?: { headless?: boolean; traceLabel?: string }
): Promise<T> {
  const session = await getSessionById(sessionId);
  
  if (!session) {
    throw new Error(`Session ${sessionId} not found or inactive`);
  }

  // Import withLinkedIn dynamically to avoid circular imports
  const { withLinkedIn } = await import("../utils/playwright/context.ts");
  
  const result = await withLinkedIn(fn, {
    ...opts,
    storageState: session.storage_state
  });

  // Update last used time
  await updateSessionLastUsed(sessionId);
  
  return result;
}
