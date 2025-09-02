import express from "express";
import type { Request, Response } from "express";
import { searchPeople } from "../../src/linkedin/peopleSearch.ts";
import { clearSessionData } from "../../src/utils/playwright/context.ts";
import { withLinkedInSession } from "../../src/utils/linkedin/sessionManager.ts";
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

// Health check endpoint
router.get("/health", (req: Request, res: Response) => {
  res.json({ status: "ok", message: "People search service is running" });
});

// Clear session endpoint
router.post("/clear-session", async (req: Request, res: Response) => {
  try {
    await clearSessionData();
    res.json({ status: "ok", message: "Session data cleared successfully" });
  } catch (error) {
    console.error("Error clearing session:", error);
    res.status(500).json({ error: "Failed to clear session data" });
  }
});

router.get("/", authenticateToken, async (req: Request, res: Response) => {
  try {
    const query = (req.query.query as string) || "";
    const sessionId = (req.query.session_id as string) || "";
    const userId = (req as any).user.uid;
    
    if (!query) return res.status(400).json({ error: "Missing query" });
    if (!sessionId) return res.status(400).json({ error: "Missing session_id" });
    
    // Set a timeout for the search operation (5 minutes)
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error("Search timeout after 5 minutes")), 5 * 60 * 1000);
    });
    
    // Use the specified session for the search
    const searchPromise = withLinkedInSession(sessionId, async (ctx, page) => {
      return await searchPeople(query);
    }, { headless: true, traceLabel: "people-search" });
    
    const results = await Promise.race([searchPromise, timeoutPromise]);
    res.json(results);
  } catch (e: any) {
    console.error("Error in people search route:", e);
    
    // Provide more specific error messages
    let errorMessage = e?.message || "Unknown error";
    let statusCode = 500;
    
    if (errorMessage.includes("Session invalid") || errorMessage.includes("redirected to login")) {
      statusCode = 401;
      errorMessage = "LinkedIn session expired. Please log in again.";
    } else if (errorMessage.includes("timeout")) {
      statusCode = 408;
      errorMessage = "Search request timed out. Please try again.";
    } else if (errorMessage.includes("not logged in")) {
      statusCode = 401;
      errorMessage = "LinkedIn authentication required. Please log in.";
    } else if (errorMessage.includes("not found or inactive")) {
      statusCode = 404;
      errorMessage = "LinkedIn session not found. Please select a valid session.";
    }
    
    res.status(statusCode).json({ error: errorMessage });
  }
});

export default router;
