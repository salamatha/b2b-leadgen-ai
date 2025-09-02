import express from "express";
import type { Response } from "express";
import { supabase } from "../supabase.ts";
import { requireUser, AuthedRequest } from "../mw/auth.ts";

const router = express.Router();

// GET /api/linkedin-sessions
router.get("/", requireUser, async (_req: AuthedRequest, res: Response) => {
  const { data, error } = await supabase
    .from("app.sessions")
    .select("id, created_at, updated_at, provider, note")
    .eq("provider", "linkedin")
    .order("created_at", { ascending: false });
  if (error) return res.status(500).json({ ok: false, error: error.message });
  return res.json({ ok: true, rows: data || [] });
});

// POST /api/linkedin-sessions
router.post("/", requireUser, express.json({ limit: "1mb" }), async (req: AuthedRequest, res: Response) => {
  const { cookies, origins, note } = req.body || {};
  if (!Array.isArray(cookies)) return res.status(400).json({ ok: false, error: "cookies[] required" });
  const { data, error } = await supabase
    .from("app.sessions")
    .insert([{ user_id: null, provider: "linkedin", cookies, origins: origins ?? [], note: note ?? null }])
    .select("id, created_at")
    .single();
  if (error) return res.status(500).json({ ok: false, error: error.message });
  return res.status(201).json({ ok: true, row: data });
});

export default router;
