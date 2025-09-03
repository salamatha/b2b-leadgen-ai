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

function sleep(ms:number){ return new Promise(r=>setTimeout(r,ms)); }

async function robustGoto(page: import("playwright").Page, url: string, opts: { attempts?: number, timeout?: number } = {}) {
  const attempts = opts.attempts ?? 3;
  const timeout = opts.timeout ?? 25000;
  let lastErr: any = null;
  for (let i = 1; i <= attempts; i++) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout });
      await stabilize(page);   // ← NEW
      return;
    } catch (e: any) {
      lastErr = e;
      await sleep(700 + i * 400);
    }
  }
  throw lastErr;
}

async function stabilize(page: import("playwright").Page, extraMs=800) {
  // tolerate SPA churn; try to reach a quiet state
  try { await page.waitForLoadState("domcontentloaded", { timeout: 15000 }); } catch {}
  try { await page.waitForLoadState("networkidle", { timeout: 7000 }); } catch {}
  await sleep(extraMs);
}

async function waitForLoggedInUI(page: import("playwright").Page, totalMs = 10*60*1000) {
  const start = Date.now();
  while (Date.now() - start < totalMs) {
    // if nav is mid-flight, give it a moment
    try { await page.waitForLoadState("domcontentloaded", { timeout: 3000 }); } catch {}
    const url = page.url();
    if (/linkedin\.com\/(feed|in|mynetwork|messaging|notifications|me)\b/i.test(url)) return true;
    const sels = [
      '[data-test-global-nav-link="profile-nav-item"]',
      '[aria-label="Global navigation"]',
      'a[href*="/mynetwork/"]',
    ];
    for (const sel of sels) {
      const loc = page.locator(sel).first();
      if (await loc.count().catch(()=>0)) return true;
    }
    if (/checkpoint|authwall/i.test(url)) {
      await robustGoto(page, "https://www.linkedin.com/");
    }
    await sleep(600);
  }
  throw new Error("Timed out waiting for logged-in UI");
}

async function retryEval<T>(page: import("playwright").Page, fn: () => Promise<T>, attempts=4): Promise<T> {
  let lastErr: any = null;
  for (let i=1;i<=attempts;i++){
    try {
      // if a navigation is racing, wait to stabilize first
      await stabilize(page, 300);
      return await fn();
    } catch (e: any) {
      const msg = String(e?.message || e);
      lastErr = e;
      // classic Playwright error when nav happens mid-evaluate:
      if (/Execution context was destroyed|Target closed|Navigation timeout/i.test(msg)) {
        await sleep(400 + i*300);
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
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
app.get("/api/_ping", (_req, res) => res.json({ ok: true, t: Date.now() }));
app.post("/api/_ping", (_req, res) => res.json({ ok: true, t: Date.now() }));

// Add auth endpoints
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ 
        ok: false, 
        error: "Email and password are required" 
      });
    }

    // TODO: Replace with real authentication logic
    // For now, accept any email/password as demo
    if (email && password) {
      return res.json({
        ok: true,
        token: "demo-token-" + Date.now(),
        userId: "demo-user-" + email.replace(/[^a-zA-Z0-9]/g, ""),
        message: "Demo login successful"
      });
    }
  } catch (error: any) {
    console.error("[auth:login] ERROR:", error);
    return res.status(500).json({ 
      ok: false, 
      error: error?.message || "Login failed" 
    });
  }
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { email, password, full_name } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ 
        ok: false, 
        error: "Email and password are required" 
      });
    }

    // TODO: Replace with real signup logic
    // For now, accept any email/password as demo
    return res.json({
      ok: true,
      token: "demo-token-" + Date.now(),
      userId: "demo-user-" + email.replace(/[^a-zA-Z0-9]/g, ""),
      message: "Demo signup successful"
    });
  } catch (error: any) {
    console.error("[auth:signup] ERROR:", error);
    return res.status(500).json({ 
      ok: false, 
      error: error?.message || "Signup failed" 
    });
  }
});

// Add in-memory progress store and a helper
type SessProgress = { status: "launching"|"waiting_login"|"saving"|"done"|"error", message?: string, sessionId?: string|null };
let latestProgress: SessProgress = { status: "launching", message: "Ready to start" };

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
    // before launching, declare holders at the top of the setImmediate callback:
    let ctx: import("playwright").BrowserContext | null = null;
    let page: import("playwright").Page | null = null;
    let TMP_DIR: string | null = null;

    try {
      // fresh temp profile every time
      TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "pw-li-create-"));
      ctx = await chromium.launchPersistentContext(TMP_DIR, {
        headless: false,
        viewport: { width: 1366, height: 900 },
        locale: "en-US",
        ignoreHTTPSErrors: true,
        args: ["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu"],
      });

      ctx.on("close", () => console.warn("[create] context closed unexpectedly"));
      page = await ctx.newPage();
      page.on("close", () => console.warn("[create] page closed unexpectedly"));
      page.on("pageerror", (err) => console.warn("[create] pageerror:", err?.message || err));
      page.on("crash", () => console.warn("[create] page crashed"));

      // Set sane defaults once on startup
      page.setDefaultTimeout(20000);
      page.setDefaultNavigationTimeout(30000);

      setProgress({ status: "waiting_login", message: "Opening LinkedIn login…" });
      await robustGoto(page, "https://www.linkedin.com/m/logout/").catch(()=>{});
      await robustGoto(page, "https://www.linkedin.com/login");
      await robustGoto(page, "https://www.linkedin.com/");     // root is lighter than /feed
      await waitForLoggedInUI(page, 10*60*1000);
      await stabilize(page, 1000);

      // ---- SAVE SESSION ----
      setProgress({ status: "saving", message: "Saving session..." });
      const state = await ctx.storageState();
      const cookies = state.cookies ?? [];
      const origins = (state as any).origins ?? [];

      // handle via Voyager API (already defined getOwnLinkedInHandle)
      const handle = await retryEval(page, async () => await getOwnLinkedInHandle(page));
      if (!handle) {
        const artifactsDir = path.resolve("server/artifacts");
        fs.mkdirSync(artifactsDir, { recursive: true });
        const shot = path.join(artifactsDir, `handle-failure-${Date.now()}.png`);
        await page.screenshot({ path: shot, fullPage: true }).catch(()=>{});
        throw new Error(`Could not determine signed-in LinkedIn handle (see ${shot})`);
      }
      const accountKey = `handle:${handle}`;

      // (optional) enrich display fields
      await robustGoto(page, `https://www.linkedin.com/in/${handle}/`);
      await stabilize(page, 800);
      const profileMeta = await retryEval(page, async () => {
        return await page.evaluate(() => {
          const get = (sel: string, attr: "content" | "href" = "content") =>
            (document.querySelector(sel) as any)?.[attr] || null;
          return {
            title: get('meta[property="og:title"]'),
            image: get('meta[property="og:image"]'),
            desc:  get('meta[property="og:description"]'),
          };
        });
      });
      const display_name = profileMeta?.title?.replace(/\s*\|\s*LinkedIn\s*$/i, "")?.trim() || null;
      const avatar_url   = profileMeta?.image || null;
      const headline     = profileMeta?.desc  || null;

      const basePayload: any = {
        user_id: handle,
        account_key: `handle:${handle}`,
        provider: "linkedin",
        cookies,
        origins,
        note: req.body?.name || null,
      };

      // Only add extended fields if we have values (we'll try; if columns don't exist, we fallback)
      const extendedPayload = {
        ...basePayload,
        ...(typeof display_name !== "undefined" ? { display_name } : {}),
        ...(typeof avatar_url   !== "undefined" ? { avatar_url }   : {}),
        ...(typeof headline     !== "undefined" ? { headline }     : {}),
      };

      let upsertData = null;
      let upsertErr: any = null;

      try {
        const r1 = await supabase
          .from("sessions")
          .upsert(extendedPayload, { onConflict: "account_key" })
          .select("id")
          .single();
        upsertData = r1.data;
        upsertErr = r1.error;
      } catch (e: any) {
        upsertErr = e;
      }

      // If extended columns are missing, retry with base payload only
      if (upsertErr && String(upsertErr.message || upsertErr).includes("does not exist")) {
        const r2 = await supabase
          .from("sessions")
          .upsert(basePayload, { onConflict: "account_key" })
          .select("id")
          .single();
        if (r2.error) throw new Error(r2.error.message);
        upsertData = r2.data;
        upsertErr = null;
      }

      if (upsertErr) throw new Error(upsertErr.message || String(upsertErr));
      const sessionId = (upsertData as any)?.id ?? null;
      setProgress({ status: "done", message: "Session saved", sessionId });

      // now it's safe to close and cleanup
      try { await page.close(); } catch {}
      try { await ctx.close(); } catch {}
      try { if (TMP_DIR) fs.rmSync(TMP_DIR, { recursive:true, force:true }); } catch {}
    } catch (e:any) {
      // before closing, capture a screenshot for debugging
      try {
        const artifactsDir = path.resolve("server/artifacts");
        fs.mkdirSync(artifactsDir, { recursive: true });
        if (page) await page.screenshot({ path: path.join(artifactsDir, `error-${Date.now()}.png`), fullPage:true });
      } catch {}
      console.error("[create] ERROR:", e?.stack || e?.message || e);
      setProgress({ status: "error", message: e?.message || "create failed" });
      // tidy up AFTER we've reported the error
      try { await page?.close(); } catch {}
      try { await ctx?.close(); } catch {}
      try { if (TMP_DIR) fs.rmSync(TMP_DIR, { recursive:true, force:true }); } catch {}
    }
  });
});

// Add a status endpoint the frontend can poll
app.get("/api/linkedin-sessions/status", (_req, res) => {
  res.json({ ok: true, progress: latestProgress });
});

// List recent sessions
app.get("/api/linkedin-sessions", async (_req: Request, res: Response) => {
  try {
    if (!supabase) return res.json({ ok: true, rows: [] });

    // Try selecting extended columns first
    let sel =
      "id, created_at, note, user_id, account_key, provider, display_name, avatar_url, headline";
    let resp = await supabase
      .from("sessions")
      .select(sel)
      .eq("provider", "linkedin")
      .order("created_at", { ascending: false })
      .limit(100);

   if (resp.error?.message?.includes("does not exist")) {
      // Fallback: select only base columns that always exist
      sel = "id, created_at, note, user_id, account_key, provider";
      resp = await supabase
        .from("sessions")
        .select(sel)
        .eq("provider", "linkedin")
        .order("created_at", { ascending: false })
        .limit(100);
    }

    if (resp.error) return res.status(500).json({ ok: false, error: resp.error.message });
    return res.json({ ok: true, count: (resp.data ?? []).length, rows: resp.data ?? [] });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || "list failed" });
  }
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

// Refresh session (re-login+update cookies & meta without creating duplicates)
app.post("/api/linkedin-sessions/refresh/:id", async (req, res) => {
  if (!supabase) return res.status(500).json({ ok:false, error:"Supabase not configured" });
  const { data: row, error: gErr } = await supabase
    .from("sessions").select("id, user_id").eq("id", req.params.id).single();
  if (gErr || !row?.user_id) return res.status(404).json({ ok:false, error:"Session not found or missing handle" });

  const handle = row.user_id;
  // Use a tmp profile to avoid reusing local cookies
  const os = await import("os"); const fs = await import("fs"); const path = await import("path");
  const { chromium } = await import("playwright");
  function mkTmp(prefix:string){ const p = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); return p; }
  const TMP_DIR = mkTmp("pw-li-refresh-");
  let ctx:any=null, page:any=null;
  try {
    ctx = await chromium.launchPersistentContext(TMP_DIR, { headless:false, args:["--disable-dev-shm-usage","--no-sandbox"] });
    page = await ctx.newPage();
    await page.goto("https://www.linkedin.com/login", { waitUntil:"domcontentloaded" });
    await page.goto("https://www.linkedin.com/feed/", { waitUntil:"domcontentloaded" });
    await Promise.race([
      page.waitForSelector('[aria-label="Global navigation"]', { timeout: 10*60*1000 }),
      page.waitForSelector('a[href*="/mynetwork/"]', { timeout: 10*60*1000 }),
    ]);
    // Go to profile for fresh meta
    await page.goto(`https://www.linkedin.com/in/${handle}/`, { waitUntil:"domcontentloaded" });
    const meta = await page.evaluate(() => {
      const g=(s:string,a:any="content")=>(document.querySelector(s) as any)?.[a]||null;
      return {
        title: g('meta[property="og:title"]'),
        image: g('meta[property="og:image"]'),
        desc:  g('meta[property="og:description"]'),
      };
    });
    const display_name = meta?.title?.replace(/\s*\|\s*LinkedIn\s*$/i, '')?.trim() || null;
    const avatar_url = meta?.image || null;
    const headline = meta?.desc || null;
    const state = await ctx.storageState();
    const cookies = state.cookies ?? [];
    const origins = (state as any).origins ?? [];

    const { error: uErr } = await supabase
      .from("sessions")
      .update({ cookies, origins, display_name, avatar_url, headline })
      .eq("id", row.id);
    if (uErr) return res.status(500).json({ ok:false, error: uErr.message });
    res.json({ ok:true, refreshed: row.id });
  } catch (e:any) {
    res.status(500).json({ ok:false, error: e?.message || "refresh failed" });
  } finally {
    try { await page?.close(); } catch {}
    try { await ctx?.close(); } catch {}
    try { fs.rmSync(TMP_DIR, { recursive:true, force:true }); } catch {}
  }
});

// Delete session (optional cleanup)
app.delete("/api/linkedin-sessions/:id", async (req, res) => {
  if (!supabase) return res.status(500).json({ ok:false, error:"Supabase not configured" });
  const { error } = await supabase.from("sessions").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ ok:false, error: error.message });
  res.json({ ok:true, deleted: req.params.id });
});

// Keep app.listen(...) unchanged
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🚀 Backend running at http://localhost:${PORT}`));
