// server/routes/linkedin.ts
import express from "express";
import path from "path";
import fs from "fs";

// Runtime import
import { chromium } from "playwright";
// Type-only imports (Playwright doesn't export these at runtime)
import type { Cookie } from "playwright";

import {
  getLinkedInSession,
  saveLinkedInSession,
  deleteLinkedInSession,
} from "../../db/linkedinSession.ts";
import withLinkedIn, { LinkedInSessionError } from "../../worker/src/utils/withLinkedIn.ts";

const router = express.Router();

/* ───────────────────────── helpers ───────────────────────── */

/** Accept string or object, unwrap common wrappers, and return {cookies, origins} or null */
function normalizeStorageState(raw: unknown): { cookies?: Cookie[]; origins?: any[] } | null {
  try {
    let obj: any = raw;
    if (!obj) return null;
    if (typeof obj === "string") {
      try { obj = JSON.parse(obj); } catch { return null; }
    }
    // Unwrap common shapes
    if (obj && (obj.storage_state || obj.session_json)) {
      obj = obj.storage_state ?? obj.session_json;
    }
    const cookies: Cookie[] = Array.isArray(obj?.cookies) ? obj.cookies : [];
    const origins: any[] = Array.isArray(obj?.origins) ? obj.origins : [];
    if (!cookies.length) return null;
    return { cookies, origins };
  } catch {
    return null;
  }
}

/* ───────────────────────── routes ───────────────────────── */

/** GET /api/linkedin/session/:userId  → do we have anything saved? */
router.get("/session/:userId", async (req, res) => {
  try {
    const state = await getLinkedInSession(req.params.userId);
    res.json({ ok: true, exists: !!state });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || "error" });
  }
});

/** PUT /api/linkedin/session/:userId  body: { storageState } */
router.put("/session/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    let storageState = req.body?.storageState;
    if (!storageState) {
      return res.status(400).json({ ok: false, error: "storageState is required" });
    }
    if (typeof storageState === "string") {
      try { storageState = JSON.parse(storageState); }
      catch { return res.status(400).json({ ok: false, error: "storageState must be JSON or JSON string" }); }
    }
    await saveLinkedInSession(userId, storageState);
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || "error" });
  }
});

/** DELETE /api/linkedin/session/:userId */
router.delete("/session/:userId", async (req, res) => {
  try {
    await deleteLinkedInSession(req.params.userId);
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || "error" });
  }
});

/** GET /api/linkedin/status?userId=...  → quick health check (loads /feed) */
router.get("/status", async (req, res) => {
  const userId = String(req.query.userId || "");
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

  try {
    await withLinkedIn(
      userId,
      async (_ctx, page) => {
        await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });
      },
      { headless: true, timeoutMs: 30000 }
    );
    return res.json({ ok: true, connected: true });
  } catch (e: any) {
    if (e instanceof LinkedInSessionError) {
      return res.json({ ok: true, connected: false, reason: e.message || "redirected_to_login" });
    }
    return res.json({ ok: true, connected: false, reason: "playwright_error", detail: e?.message });
  }
});

/** GET /api/linkedin/status-verbose?userId=...  → diagnostics (cookie presence) */
router.get("/status-verbose", async (req, res) => {
  const userId = String(req.query.userId || "");
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

  try {
    const raw = await getLinkedInSession(userId);
    let parsed: any = raw;
    if (typeof parsed === "string") { try { parsed = JSON.parse(parsed); } catch {} }
    if (parsed && (parsed.storage_state || parsed.session_json)) {
      parsed = parsed.storage_state ?? parsed.session_json;
    }
    const cookies: Cookie[] = Array.isArray(parsed?.cookies) ? parsed.cookies : [];
    const names = cookies.map((c) => `${c.name}@${(c as any).domain || "?"}`);
    const has_li_at = cookies.some((c) => c.name === "li_at");
    const has_jsession = cookies.some((c) => c.name === "JSESSIONID");

    res.json({
      ok: true,
      cookieCount: cookies.length,
      has_li_at,
      has_jsession,
      sample: names.slice(0, 12),
    });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || "status-verbose failed" });
  }
});

/** POST /api/linkedin/cookie { userId, li_at, expires? } → inject li_at cookie into saved state */
router.post("/cookie", async (req, res) => {
  try {
    const { userId, li_at, expires } = req.body || {};
    if (!userId || !li_at) return res.status(400).json({ ok: false, error: "userId and li_at required" });

    const raw = await getLinkedInSession(userId);
    const st = normalizeStorageState(raw) || { cookies: [], origins: [] };
    const filtered = (st.cookies || []).filter((c) => c.name !== "li_at");

    filtered.push({
      name: "li_at",
      value: String(li_at),
      domain: ".linkedin.com",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "None",
      // seconds since epoch (approx 30 days if not provided)
      expires: typeof expires === "number" ? expires : Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    } as Cookie);

    const newState = { cookies: filtered, origins: st.origins || [] };
    await saveLinkedInSession(userId, newState);

    // Try a quick validation load
    try {
      await withLinkedIn(
        userId,
        async (_ctx, page) => {
          await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });
        },
        { headless: true, timeoutMs: 30000 }
      );
      return res.json({ ok: true, validated: true });
    } catch (e: any) {
      return res.json({ ok: true, validated: false, reason: e?.message || "unknown" });
    }
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || "cookie inject failed" });
  }
});

/**
 * POST /api/linkedin/open-login
 * Opens a **headful** Chromium with a persistent profile per user.
 * After you complete login / 2FA and land on a logged-in page, we auto-save storageState to DB.
 */
router.post("/open-login", async (req, res) => {
  const { userId } = req.body || {};
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

  const profilesRoot = path.resolve(process.cwd(), "server", ".li-profiles");
  fs.mkdirSync(profilesRoot, { recursive: true });
  const userDataDir = path.join(profilesRoot, userId);

  try {
    const ctx = await chromium.launchPersistentContext(userDataDir, {
      headless: false, // show the browser so you can pass checkpoint/2FA
      viewport: { width: 1366, height: 860 },
      ignoreHTTPSErrors: true,
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      slowMo: 50,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--force-color-profile=srgb",
        "--no-first-run",
      ],
    });

    const page = await ctx.newPage();
    await page.goto("https://www.linkedin.com/login", { waitUntil: "domcontentloaded" });

    // Background watcher: when you reach a logged-in area, save to DB
    (async () => {
      for (let i = 0; i < 120; i++) { // ~6 minutes
        await page.waitForTimeout(3000).catch(() => {});
        const u = page.url();
        if (/linkedin\.com\/(feed|in|mynetwork|messaging|notifications)\//i.test(u)) {
          const fresh = await ctx.storageState();
          await saveLinkedInSession(userId, fresh as any);
          break;
        }
      }
    })().catch(() => {});

    return res.json({
      ok: true,
      message:
        "Headful browser opened. Complete LinkedIn login (captcha/OTP/2FA if asked). Once you land on feed/profile, the session will auto-save.",
    });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || "open-login failed" });
  }
});

/** POST /api/linkedin/force-logout */
router.post("/force-logout", async (req, res) => {
  const { userId } = req.body || {};
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });
  await deleteLinkedInSession(userId);
  res.json({ ok: true });
});

export default router;
