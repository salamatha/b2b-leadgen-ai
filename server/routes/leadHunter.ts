// server/routes/leadHunter.ts
import express from "express";
import { supabase } from "../db/supabase.ts";
import { previewSearch, scrapeLinkedInSearch } from "../../worker/src/scrapers/linkedin.ts";
import { huntDecisionMakers } from "../../worker/src/hunter/hunterFlow.ts";
import { LinkedInSessionError } from "../../worker/src/utils/withLinkedIn.ts";

const router = express.Router();

type Vertical = "companies" | "people" | "jobs" | "posts";

/* ----------------------------- helpers ----------------------------- */
function cleanKeywords(msg: string) {
  let s = String(msg || "").trim();
  s = s.replace(/^(find|show|get|i need|i want|please find|search)\b[:\s-]*/i, "");
  s = s.replace(/\b(with|including)\s+decision\s+makers?$/i, "").trim();
  s = s.replace(/\s+/g, " ");
  return s;
}

function parseMessage(message: string): {
  type: Vertical;
  keywords: string;
  location?: string;
  wantDM: boolean;
} {
  const original = message.trim();

  // Detect & remove "with decision makers" first
  const wantDM = /\bwith\s+decision\s+makers?\b/i.test(original);
  const msgNoDM = original.replace(/\bwith\s+decision\s+makers?\b/i, "").trim();

  // Determine vertical
  const msgLower = msgNoDM.toLowerCase();
  let type: Vertical = "companies";
  if (/(people|profiles|persons|contacts)\b/.test(msgLower)) type = "people";
  if (/\b(jobs?|hiring|openings)\b/.test(msgLower)) type = "jobs";
  if (/\b(posts?|content)\b/.test(msgLower)) type = "posts";

  // Extract trailing "in <location>"
  let location: string | undefined;
  const m = /(.+?)\s+in\s+([a-z0-9 ,._-]+)$/i.exec(msgNoDM);
  const baseText = m ? m[1] : msgNoDM;
  if (m) location = m[2].trim();

  // Clean keywords (drop leading verbs etc.)
  const keywords = cleanKeywords(baseText);

  return { type, keywords, location, wantDM };
}


function buildUrl(type: Vertical, keywords: string, location?: string) {
  const q = encodeURIComponent((keywords || "").trim());
  const kwWithLoc = location ? encodeURIComponent(`${(keywords || "").trim()} ${location.trim()}`) : q;
  switch (type) {
    case "people":
      return `https://www.linkedin.com/search/results/people/?keywords=${kwWithLoc}`;
    case "jobs":
      return `https://www.linkedin.com/jobs/search/?keywords=${q}${location ? `&location=${encodeURIComponent(location.trim())}` : ""}`;
    case "posts":
      return `https://www.linkedin.com/search/results/content/?keywords=${kwWithLoc}`;
    default:
    case "companies":
      return `https://www.linkedin.com/search/results/companies/?keywords=${kwWithLoc}`;
  }
}

/* ----------------------------- diagnostics ----------------------------- */
router.get("/ping", (_req, res) => {
  res.json({ ok: true, route: "lead-hunter", tip: "POST /preview or /chat" });
});

/* ----------------------------- PREVIEW ----------------------------- */
/**
 * POST /api/lead-hunter/preview
 * Body option A: { userId, mode: "companies"|"people", filtersOrQuery: { keywords: string } }
 * Body option B: { userId, message: "find fintech in india" }
 */
router.post("/preview", async (req, res) => {
  try {
    const { userId, mode, filtersOrQuery, message } = req.body || {};
    if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

    let vertical: "companies" | "people" = "companies";
    let urlOrQuery = "";

    if (message) {
      const parsed = parseMessage(String(message));
      vertical = parsed.type === "people" ? "people" : "companies";
      urlOrQuery = parsed.location ? `${parsed.keywords} ${parsed.location}` : parsed.keywords;
    } else {
      vertical = mode === "people" ? "people" : "companies";
      if (typeof filtersOrQuery === "string") urlOrQuery = filtersOrQuery.trim();
      else if (filtersOrQuery?.keywords) urlOrQuery = String(filtersOrQuery.keywords).trim();
      else return res.status(400).json({ ok: false, error: "filtersOrQuery.keywords or message required" });
    }

    const preview = await previewSearch(String(userId), urlOrQuery, vertical);
    return res.json({ ok: true, mode: vertical, preview });
  } catch (e: any) {
    if (e instanceof LinkedInSessionError || /Session invalid/i.test(e?.message)) {
      return res
        .status(401)
        .json({ ok: false, code: "LINKEDIN_SESSION_INVALID", error: e?.message || "LinkedIn session invalid" });
    }
    console.error("lead-hunter/preview error:", e);
    return res.status(500).json({ ok: false, error: e?.message || "preview failed" });
  }
});

/* ----------------------------- CHAT ----------------------------- */
/**
 * POST /api/lead-hunter/chat
 * Body: { userId, message }
 */
router.post("/chat", async (req, res) => {
  const { userId, message, messages } = req.body || {};

  // Support both formats: { message } or { messages: [...] }
  let finalMessage = message;
  if (!finalMessage && Array.isArray(messages) && messages.length > 0) {
    const last = messages[messages.length - 1];
    finalMessage = last?.text || "";
  }

  if (!userId || !finalMessage) {
    return res.status(400).json({ error: "userId and message required" });
  }

  // Now use finalMessage instead of message
  const parsed = parseMessage(finalMessage);
  const url = buildUrl(parsed.type, parsed.keywords, parsed.location);

  return res.json({ ok: true, parsed, url });
});

/* ----------------------------- SAVE FROM CHAT ----------------------------- */
router.post("/save-from-chat", async (req, res) => {
  try {
    const { userId, name, lastMessage } = req.body || {};
    if (!userId || !name || !lastMessage) {
      return res.status(400).json({ error: "userId, name, lastMessage required" });
    }

    const parsed = parseMessage(String(lastMessage));
    const url = buildUrl(parsed.type, parsed.keywords, parsed.location);

    const { data, error } = await supabase
      .from("agents")
      .insert({
        user_id: String(userId),
        name: String(name),
        type: String(parsed.type),
        search_url: url,
        config: { keywords: parsed.keywords, location: parsed.location, from: "chat" },
      })
      .select("*")
      .maybeSingle();
    if (error) throw error;

    return res.json({ success: true, agent: data });
  } catch (e: any) {
    console.error("save-from-chat error:", e);
    return res.status(500).json({ error: e?.message || "save-from-chat failed" });
  }
});

export default router;
