import express from "express";
import type { Request, Response } from "express";
import { chromium } from "playwright";
import path from "path";
import fs from "fs";
import { supabase } from "../supabase.ts";

const router = express.Router();

// POST /api/linkedin-sessions/create
// Opens headful browser, waits for login, saves storageState to Supabase, closes.
router.post("/create", async (_req: Request, res: Response) => {
  const USER_DATA_DIR = path.resolve(".pw-li");
  if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });

  const ctx = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false, // OPEN A REAL WINDOW
    viewport: { width: 1366, height: 900 },
    locale: "en-US",
  });
  const page = await ctx.newPage();

  try {
    console.log("[sessions:create] Opening LinkedIn...");
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });
    // Wait up to 10 minutes for manual login/2FA
    await page.waitForSelector(
      '[data-test-global-nav-link="profile-nav-item"], [data-test-global-nav-link="mynetwork-nav-item"]',
      { timeout: 10 * 60 * 1000 }
    );
    console.log("[sessions:create] Login detected, capturing storageState...");

    const state = await ctx.storageState();
    const cookies = state.cookies ?? [];
    const origins = (state as any).origins ?? [];

    // Save to Supabase
    const { data, error } = await supabase
      .from("app.sessions")
      .insert([{ user_id: null, provider: "linkedin", cookies, origins, note: "interactive login" }])
      .select("id")
      .single();

    if (error) {
      console.error("[sessions:create] Supabase error:", error.message);
      return res.status(500).json({ ok: false, error: error.message });
    }

    console.log("[sessions:create] Saved session", data?.id);
    return res.json({ ok: true, sessionId: data?.id ?? null });
  } catch (e: any) {
    console.error("[sessions:create] Failed:", e?.message || e);
    return res.status(500).json({ ok: false, error: e?.message || "create failed" });
  } finally {
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
    console.log("[sessions:create] Browser closed.");
  }
});

export default router;
