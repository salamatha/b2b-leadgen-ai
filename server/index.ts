// server/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "./supabase.ts";
import type { Request, Response } from "express";
import crypto from "crypto";
import os from "os";

// optional if you use __dirname/__filename
import { fileURLToPath } from "url";
import { dirname } from "path";
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function sha256(s: string) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function mkTmpDir(prefix: string) {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return p;
}

async function getOwnLinkedInHandle(page: import("playwright").Page): Promise<string | null> {
  // --- 1) API-first: voyager /me (preferred)
  try {
    const handle = await page.evaluate(async () => {
      function getCsrf(): string | null {
        const m = document.cookie.match(/JSESSIONID="([^"]+)"/);
        return m ? m[1] : null;
      }
      async function tryEndpoint(url: string): Promise<string | null> {
        const csrf = getCsrf();
        if (!csrf) return null;
        const r = await fetch(url, {
          headers: {
            "csrf-token": csrf,
            "accept": "application/json",
          },
          credentials: "include",
        });
        if (!r.ok) return null;
        const j = await r.json();
        // Common shapes:
        // 1) /voyager/api/me  -> j.miniProfile.publicIdentifier
        // 2) /voyager/api/identity/profiles/me -> j.data.publicIdentifier OR j.publicIdentifier
        const viaMini = (j as any)?.miniProfile?.publicIdentifier;
        const viaData = (j as any)?.data?.publicIdentifier ?? (j as any)?.publicIdentifier;
        const h = (viaMini || viaData || "").toString().trim();
        return h || null;
      }
      return (await tryEndpoint("/voyager/api/me")) || (await tryEndpoint("/voyager/api/identity/profiles/me"));
    });
    if (handle) {
      console.log("[handle] via voyager API:", handle);
      return handle.toLowerCase();
    }
  } catch (e: any) {
    console.log("[handle] voyager API failed:", e?.message);
  }

  // --- 2) URL-based fallbacks
  try {
    await page.goto("https://www.linkedin.com/me/", { waitUntil: "networkidle" });
    const url1 = page.url();
    console.log("[handle] after /me/ url:", url1);
    const m1 = url1.match(/\/in\/([^\/?#]+)\//i);
    if (m1?.[1]) return m1[1].toLowerCase();
  } catch (e: any) {
    console.log("[handle] /me redirect failed:", e?.message);
  }

  // Try to open the profile from the Me menu (with retries)
  try {
    for (let i = 0; i < 3; i++) {
      const meBtnSels = [
        '[data-test-global-nav-link="profile-nav-item"]',
        'button[aria-label="Me"]',
        'button.global-nav__me',
        'img.global-nav__me-photo',
      ];
      let clicked = false;
      for (const sel of meBtnSels) {
        const el = await page.$(sel);
        if (el) { await el.click({ delay: 100 }); clicked = true; console.log("[handle] clicked Me via", sel); break; }
      }
      const profileLink = await page.$('a[href^="https://www.linkedin.com/in/"], a[href^="/in/"]');
      if (profileLink) {
        const href = await profileLink.getAttribute("href");
        if (href) {
          await Promise.all([
            page.waitForLoadState("networkidle"),
            page.goto(href.startsWith("http") ? href : new URL(href, "https://www.linkedin.com").toString()),
          ]);
          const url2 = page.url();
          console.log("[handle] after profile click url:", url2);
          const m2 = url2.match(/\/in\/([^\/?#]+)\//i);
          if (m2?.[1]) return m2[1].toLowerCase();
        }
      }
      if (!clicked) await page.waitForTimeout(800);
    }
  } catch (e: any) {
    console.log("[handle] Me→Profile flow failed:", e?.message);
  }

  // Try canonical / og:url on whatever page we have
  try {
    const canon = await page.$eval('link[rel="canonical"]', (el: any) => el?.href || null).catch(() => null);
    const og = await page.$eval('meta[property="og:url"]', (el: any) => el?.content || null).catch(() => null);
    console.log("[handle] canonical:", canon, "og:url:", og);
    const src = canon || og || page.url();
    const m3 = src.match(/\/in\/([^\/?#]+)\//i);
    if (m3?.[1]) return m3[1].toLowerCase();
  } catch (e: any) {
    console.log("[handle] meta parse failed:", e?.message);
  }

  return null;
}

function assertEnv() {
  const missing:string[] = [];
  if (!process.env.SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length) {
    console.warn("[env] Missing:", missing.join(", "));
  } else {
    console.log("[env] Supabase envs present");
  }
}
assertEnv();

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

// helpful: keep connections alive longer
// @ts-ignore
app.keepAliveTimeout = 120000; // 120s
// @ts-ignore
app.headersTimeout = 125000;

console.log("LOADED FILE:", __filename);

// Add a simple health route
app.post("/api/_ping", (_req, res) => res.json({ ok: true, t: Date.now() }));

// Add in-memory progress store and a helper
type SessProgress = { status: "idle"|"launching"|"waiting_login"|"saving"|"done"|"error", message?: string, sessionId?: string|null };
let latestProgress: SessProgress = { status: "idle" };

function setProgress(p: Partial<SessProgress>) {
  latestProgress = { ...latestProgress, ...p };
  console.log("[progress]", latestProgress);
}

// Fire-and-forget session creation
app.post("/api/linkedin-sessions", async (req, res) => {
  // respond immediately; UI polls status
  setProgress({ status: "launching", message: "Opening browser..." });
  res.status(202).json({ ok: true, started: true });

  setImmediate(async () => {
    let ctx: import("playwright").BrowserContext | null = null;
    let page: import("playwright").Page | null = null;
    const TMP_DIR = mkTmpDir("pw-li-create-"); // ← fresh throwaway
    try {
      ctx = await chromium.launchPersistentContext(TMP_DIR, {
        headless: false,
        viewport: { width: 1366, height: 900 },
        locale: "en-US",
        args: ["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu"],
      });
      page = await ctx.newPage();

      // always force login; do NOT touch any local long-lived profile
      setProgress({ status: "waiting_login", message: "Navigate to login…" });
      await page.goto("https://www.linkedin.com/m/logout/", { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.goto("https://www.linkedin.com/login", { waitUntil: "domcontentloaded" });
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });
      await Promise.race([
        page.waitForSelector('[data-test-global-nav-link="profile-nav-item"]', { timeout: 10 * 60 * 1000 }),
        page.waitForSelector('[aria-label="Global navigation"]', { timeout: 10 * 60 * 1000 }),
        page.waitForSelector('a[href*="/mynetwork/"]', { timeout: 10 * 60 * 1000 }),
      ]);

      // robust handle detection (your getOwnLinkedInHandle helper)
      setProgress({ status: "saving", message: "Saving session..." });
      const state = await ctx.storageState();
      const cookies = state.cookies ?? [];
      const origins = (state as any).origins ?? [];

      const handle = await getOwnLinkedInHandle(page); // must return your /in/<handle>
      if (!handle) throw new Error("Could not determine signed-in LinkedIn handle");
      const accountKey = `handle:${handle}`;

      // UPSERT into public.sessions (user_id=text handle, account_key unique)
      let sessionId: string | null = null;
      if (!supabase) {
        console.warn("[supabase] Not configured; skipping DB");
      } else {
        const payload = {
          user_id: handle,          // TEXT handle (e.g., "sameer-gy-72a1b363")
          account_key: accountKey,  // "handle:<handle>" (unique)
          provider: "linkedin",
          cookies,
          origins,
          note: req.body?.name || null,
        };
        const { data, error } = await supabase
          .from("sessions")
          .upsert(payload, { onConflict: "account_key" })  // dedupe by handle
          .select("id, user_id, account_key")
          .single();
        if (error) throw new Error(error.message);
        console.log("[supabase] upsert ok:", data);
        sessionId = (data as any)?.id ?? null;
      }
      setProgress({ status: "done", message: "Session saved", sessionId });
    } catch (e: any) {
      console.error("[sessions:create] ERROR:", e?.stack || e?.message || e);
      setProgress({ status: "error", message: e?.message || "create failed" });
    } finally {
      try { await page?.close(); } catch {}
      try { await ctx?.close(); } catch {}
      // remove the temp profile so nothing persists locally
      try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
    }
  });
});

// Add a status endpoint the frontend can poll
app.get("/api/linkedin-sessions/status", (_req, res) => {
  res.json({ ok: true, progress: latestProgress });
});

// List recent sessions
app.get("/api/linkedin-sessions", async (_req: Request, res: Response) => {
  if (!supabase) return res.json({ ok: true, rows: [] });
  const { data, error } = await supabase
    .from("sessions")
    .select("id, created_at, note, user_id, account_key")
    .eq("provider", "linkedin")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return res.status(500).json({ ok: false, error: error.message });
  res.json({ ok: true, rows: data ?? [] });
});

// Apply session to local profile
app.post("/api/linkedin-sessions/apply/:id", async (req: Request, res: Response) => {
  try {
    if (!supabase) return res.status(500).json({ ok: false, error: "Supabase not configured" });
    const id = req.params.id;
    const { data, error } = await supabase
      .from("sessions")
      .select("id, user_id, cookies")
      .eq("id", id)
      .single();
    if (error || !data) return res.status(404).json({ ok: false, error: "Session not found" });
    if (!data.user_id) return res.status(400).json({ ok: false, error: "Session missing user_id (handle)" });

    const handle = data.user_id as string;
    const PROFILE_DIR = path.resolve(`.pw-li-${handle}`); // per-user dir
    if (!fs.existsSync(PROFILE_DIR)) fs.mkdirSync(PROFILE_DIR, { recursive: true });

    // materialize cookies into that profile
    const ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
      headless: true,
      args: ["--disable-dev-shm-usage", "--no-sandbox"],
    });
    try {
      const normalized = (data as any).cookies?.map((c: any) => ({
        name: c.name,
        value: c.value,
        domain: (c.domain || "").replace(/^\./, ""),
        path: c.path || "/",
        httpOnly: !!c.httpOnly,
        secure: !!c.secure,
        sameSite: c.sameSite || "Lax",
        expires: typeof c.expires === "number" ? c.expires : undefined,
      })) || [];
      await ctx.addCookies(normalized);
    } finally {
      await ctx.close().catch(() => {});
    }
    return res.json({ ok: true, applied: id, profileDir: PROFILE_DIR });
  } catch (e: any) {
    console.error("[sessions:apply] ERROR:", e?.stack || e?.message || e);
    return res.status(500).json({ ok: false, error: e?.message || "apply failed" });
  }
});

// Keep app.listen(...) unchanged
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🚀 Backend running at http://localhost:${PORT}`));
