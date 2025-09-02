// Simple test server for unified LinkedIn session creation
import express from 'express';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import cors from 'cors';

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Debug route
app.post("/api/_ping", (_req, res) => res.json({ ok: true, t: Date.now() }));

// Unified LinkedIn session creation handler
async function handleCreateLinkedInSession(req, res) {
  try {
    console.log("[sessions:create] payload:", req.body);
    const USER_DATA_DIR = path.resolve(".pw-li");
    if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });

    console.log("[sessions:create] launching headful browser…");
    const ctx = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: false,
      viewport: { width: 1366, height: 900 },
      locale: "en-US",
      args: ["--disable-dev-shm-usage", "--no-sandbox"],
    });
    const page = await ctx.newPage();

    console.log("[sessions:create] navigating to LinkedIn feed…");
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });

    console.log("[sessions:create] waiting for login (10 min timeout) …");
    await page.waitForSelector(
      '[data-test-global-nav-link="profile-nav-item"], [data-test-global-nav-link="mynetwork-nav-item"]',
      { timeout: 10 * 60 * 1000 }
    );
    console.log("[sessions:create] login detected; capturing storageState");

    const state = await ctx.storageState();
    const cookies = state.cookies ?? [];
    const origins = state.origins ?? [];

    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
    console.log("[sessions:create] browser closed");
    
    return res.json({ 
      ok: true, 
      sessionId: "test-session-" + Date.now(), 
      cookies: cookies.length, 
      origins: origins.length,
      note: req.body?.name || "interactive login"
    });
  } catch (e) {
    console.error("[sessions:create] ERROR:", e?.stack || e?.message || e);
    return res.status(500).json({ ok: false, error: e?.message || "create failed" });
  }
}

// Mount BOTH paths to the same handler:
app.post("/api/linkedin-sessions", handleCreateLinkedInSession);
app.post("/api/linkedin-sessions/create", handleCreateLinkedInSession);

// Health endpoint
app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`🚀 Unified LinkedIn Session Server running at http://localhost:${PORT}`);
  console.log(`📝 Available endpoints:`);
  console.log(`   POST /api/linkedin-sessions`);
  console.log(`   POST /api/linkedin-sessions/create`);
  console.log(`   POST /api/_ping`);
  console.log(`   GET  /api/health`);
  console.log(`\n🎯 Both endpoints provide identical functionality!`);
});
