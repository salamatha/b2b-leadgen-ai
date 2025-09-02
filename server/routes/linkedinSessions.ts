import express from "express";
import type { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { withLinkedIn } from "../../src/utils/playwright/context.ts";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";

// Authentication middleware
const authenticateToken = (req: Request, res: Response, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    (req as any).user = user;
    next();
  });
};

const router = express.Router();
const prisma = new PrismaClient();

// Get all sessions for a user
router.get("/", authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.uid;

    const sessions = await prisma.linkedin_sessions.findMany({
      where: { 
        user_id: userId,
        is_active: true 
      },
      select: {
        id: true,
        name: true,
        email: true,
        created_at: true,
        last_used_at: true,
        is_active: true
      },
      orderBy: { last_used_at: 'desc' }
    });

    res.json(sessions);
  } catch (error) {
    console.error("Error fetching sessions:", error);
    res.status(500).json({ error: "Failed to fetch sessions" });
  }
});

// Create a new session
router.post("/", authenticateToken, async (req: Request, res: Response) => {
  try {
    const { name, email } = req.body;
    const userId = (req as any).user.uid;
    
    if (!name) {
      return res.status(400).json({ error: "name is required" });
    }

    // Create session by logging in
    const sessionData = await withLinkedIn(async (ctx, page) => {
      // Get the storage state from the context
      const storageState = await ctx.storageState();
      
      // Get some basic info about the session
      const currentUrl = page.url();
      const pageTitle = await page.title();
      
      return {
        storageState,
        metadata: {
          url: currentUrl,
          title: pageTitle,
          created_at: new Date().toISOString()
        }
      };
    }, { headless: false, traceLabel: "create-session" });

    // Save to database
    const session = await prisma.linkedin_sessions.create({
      data: {
        user_id,
        name,
        email: email || null,
        storage_state: sessionData.storageState,
        session_json: sessionData.metadata,
        last_used_at: new Date()
      },
      select: {
        id: true,
        name: true,
        email: true,
        created_at: true,
        last_used_at: true,
        is_active: true
      }
    });

    res.json(session);
  } catch (error) {
    console.error("Error creating session:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Failed to create session" });
  }
});

// Test a session
router.post("/:sessionId/test", authenticateToken, async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    const userId = (req as any).user.uid;
    
    const session = await prisma.linkedin_sessions.findFirst({
      where: { 
        id: sessionId,
        user_id: userId,
        is_active: true
      }
    });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    // Test the session by trying to use it
    const result = await withLinkedIn(async (ctx, page) => {
      const currentUrl = page.url();
      const pageTitle = await page.title();
      
      return {
        url: currentUrl,
        title: pageTitle,
        status: "valid"
      };
    }, { 
      headless: true, 
      traceLabel: "test-session",
      storageState: session.storage_state as any
    });

    // Update last used time
    await prisma.linkedin_sessions.update({
      where: { id: sessionId },
      data: { last_used_at: new Date() }
    });

    res.json(result);
  } catch (error) {
    console.error("Error testing session:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Session test failed" });
  }
});

// Delete a session
router.delete("/:sessionId", authenticateToken, async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    const userId = (req as any).user.uid;
    
    const session = await prisma.linkedin_sessions.findFirst({
      where: { 
        id: sessionId,
        user_id: userId,
        is_active: true
      }
    });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    // Soft delete by setting is_active to false
    await prisma.linkedin_sessions.update({
      where: { id: sessionId },
      data: { is_active: false }
    });

    res.json({ message: "Session deleted successfully" });
  } catch (error) {
    console.error("Error deleting session:", error);
    res.status(500).json({ error: "Failed to delete session" });
  }
});

// Update session name
router.patch("/:sessionId", authenticateToken, async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    const { name, email } = req.body;
    const userId = (req as any).user.uid;
    
    const session = await prisma.linkedin_sessions.findFirst({
      where: { 
        id: sessionId,
        user_id: userId,
        is_active: true
      }
    });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const updatedSession = await prisma.linkedin_sessions.update({
      where: { id: sessionId },
      data: {
        ...(name && { name }),
        ...(email !== undefined && { email }),
        updated_at: new Date()
      },
      select: {
        id: true,
        name: true,
        email: true,
        created_at: true,
        last_used_at: true,
        is_active: true
      }
    });

    res.json(updatedSession);
  } catch (error) {
    console.error("Error updating session:", error);
    res.status(500).json({ error: "Failed to update session" });
  }
});

export default router;
