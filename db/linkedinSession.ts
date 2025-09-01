// db/linkedinSession.ts
import { prisma } from "./prisma.ts";

/**
 * Return the stored Playwright storageState for a user (or null).
 * Works even if user_id is NOT unique in the DB.
 */
export async function getLinkedInSession(userId: string) {
  // prefer the most recently updated one if multiple rows exist
  const row = await prisma.linkedin_sessions.findFirst({
    where: { user_id: userId },
    orderBy: { updated_at: "desc" },
    select: { storage_state: true },
  });
  return row?.storage_state ?? null;
}

/**
 * Save/replace storageState for a user.
 * If user_id is unique in your schema, this acts like UPSERT.
 * If not unique, it updates latest row; if none, inserts a new one.
 */
export async function saveLinkedInSession(userId: string, storageState: unknown) {
  // try update the most recent row
  const latest = await prisma.linkedin_sessions.findFirst({
    where: { user_id: userId },
    orderBy: { updated_at: "desc" },
    select: { id: true },
  });

  if (latest?.id != null) {
    await prisma.linkedin_sessions.update({
      where: { id: latest.id },
      data: { storage_state: storageState, updated_at: new Date() },
    });
    return;
  }

  // no existing row -> insert
  await prisma.linkedin_sessions.create({
    data: {
      user_id: userId,
      storage_state: storageState as any,
      created_at: new Date(),
      updated_at: new Date(),
    },
  });
}

/**
 * Remove all sessions for a user (robust even without unique constraint).
 */
export async function deleteLinkedInSession(userId: string) {
  await prisma.linkedin_sessions.deleteMany({ where: { user_id: userId } });
}
