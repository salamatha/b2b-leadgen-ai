// server/routes/leadHunterAI.ts
import { Router } from "express";
import { previewSearch, scrapeEntities } from "../../worker/src/scrapers/linkedin.ts";
import { prisma } from "../../db/prisma.ts";
import { LinkedInApi, LinkedInSessionInvalid } from "../../worker/src/linkedin/apiClient.ts";


type Vertical = "companies" | "people" | "jobs" | "posts";

type Plan = {
  intent: Vertical;
  query: string;
  location?: string;
  needDecisionMakers?: boolean;
};

/* ---------------- helpers ---------------- */

function cleanKeywords(s: string) {
  return s.trim().replace(/\s+/g, " ");
}

function clean(s: string) { return s.trim().replace(/\s+/g, " "); }
function buildUrlFromPlan(p: Plan): { url: string; vertical: "companies" | "people"; keywords: string } {
  const vertical: "companies" | "people" = p.intent === "people" ? "people" : "companies";
  const keywords = clean([p.query, p.location].filter(Boolean).join(" "));
  const kw = encodeURIComponent(keywords || " ");
  const url = vertical === "people"
    ? `https://www.linkedin.com/search/results/people/?keywords=${kw}`
    : `https://www.linkedin.com/search/results/companies/?keywords=${kw}`;
  return { url, vertical, keywords };
}

function parseMessageToPlan(message: string): Plan {
  const m = String(message || "").trim();
  const needDecisionMakers = /\bwith\s+decision\s+makers?\b/i.test(m);
  const core = m.replace(/\bwith\s+decision\s+makers?\b/i, "").trim();

  let intent: Vertical = "companies";
  if (/(people|profiles|contacts)\b/i.test(core)) intent = "people";
  else if (/\bjobs?\b/i.test(core)) intent = "jobs";
  else if (/\bposts?\b/i.test(core)) intent = "posts";

  let query = core;
  let location: string | undefined;
  const locMatch = /(.+?)\s+in\s+([a-z0-9 ,._-]+)$/i.exec(core);
  if (locMatch) {
    query = locMatch[1];
    location = locMatch[2];
  }

  return { intent, query: cleanKeywords(query), location: location?.trim(), needDecisionMakers };
}

/* ---------------- router ---------------- */

const router = Router();

/** POST /api/lead-hunter/ai/chat  → returns a plan */
router.post("/chat", async (req, res) => {
  try {
    const { userId, messages } = req.body || {};
    if (!userId || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "userId and messages required" });
    }
    const lastUser = [...messages].reverse().find((m: any) => m?.role === "user")?.text || "";
    if (!lastUser) return res.json({ type: "ask", message: "Tell me what you’re hunting for." });

    const plan = parseMessageToPlan(lastUser);
    const loc = plan.location ? ` in ${plan.location}` : "";
    const dm = plan.needDecisionMakers ? " with decision makers" : "";
    const summary =
      plan.intent === "people"
        ? `Search people for “${plan.query}”${loc}${dm}.`
        : `Search companies for “${plan.query}”${loc}${dm}.`;

    return res.json({ type: "confirm", plan, summary });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || "chat failed" });
  }
});

/**
 * POST /api/lead-hunter/ai/preview
 * Body:
 *  { userId, plan? , mode?, filtersOrQuery?, debug? }
 *  - If debug=true, returns { ok, url, results, meta, debug }
 */
// server/routes/leadHunterAI.ts  (replace the /preview handler)

router.post("/preview", async (req, res) => {
  const { userId, plan, mode, filtersOrQuery, debug } = req.body || {};
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

  try {
    // figure out input
    let vertical: "companies" | "people" = "companies";
    let keywords = "";
    let constructedUrl = "";

    if (plan) {
      const b = buildUrlFromPlan(plan as Plan);
      vertical = b.vertical;
      keywords = b.keywords;
      constructedUrl = b.url;
    } else {
      vertical = mode === "people" ? "people" : "companies";
      if (typeof filtersOrQuery === "string") {
        keywords = clean(filtersOrQuery);
      } else if (filtersOrQuery?.keywords) {
        keywords = clean(String(filtersOrQuery.keywords));
      } else {
        return res.status(400).json({ ok: false, error: "plan or filtersOrQuery required" });
      }
      const kw = encodeURIComponent(keywords || " ");
      constructedUrl = vertical === "people"
        ? `https://www.linkedin.com/search/results/people/?keywords=${kw}`
        : `https://www.linkedin.com/search/results/companies/?keywords=${kw}`;
    }

    // call our internal LinkedIn API client (no UI)
    const api = await LinkedInApi.init(userId, !!debug);
    let rows: any[] = [];
    try {
      rows = vertical === "people"
        ? await api.searchPeople({ keywords, count: 25 })
        : await api.searchCompanies({ keywords, count: 25 });
    } finally {
      api.close();
    }

    return res.json({
      ok: true,
      url: constructedUrl,       // human-checkable LinkedIn URL
      results: rows,             // parsed rows (like PhantomBuster output)
      meta: { vertical, count: rows.length }
    });
  } catch (e: any) {
    if (e instanceof LinkedInSessionInvalid) {
      return res.status(401).json({ ok: false, error: e.message, code: e.code });
    }
    return res.status(500).json({ ok: false, error: e?.message || "preview failed" });
  }
});

/** POST /api/lead-hunter/ai/confirm → kicks off a background run */
router.post("/confirm", async (req, res) => {
  try {
    const { userId, plan } = req.body || {};
    if (!userId || !plan) return res.status(400).json({ ok: false, error: "userId and plan required" });

    const { url, vertical } = buildUrlFromPlan(plan as Plan);
    const run = await prisma.runs.create({
      data: {
        user_id: userId,
        type: "lead_hunt",
        status: "running",
        query: String((plan as Plan).query || ""),
        params_json: { mode: vertical, url, plan },
      },
    });

    import("../../worker/src/hunter/chainHunter.ts").then(({ huntCompaniesPeopleProfiles }) => {
      huntCompaniesPeopleProfiles({ userId, query: url, vertical, debug: false })
        .then(async () => {
          await prisma.runs.update({ where: { id: run.id }, data: { status: "succeeded" } });
        })
        .catch(async (e) => {
          await prisma.runs.update({
            where: { id: run.id },
            data: { status: "failed", error_json: { message: e.message } },
          });
        });
    });

    return res.json({ ok: true, runId: run.id, url });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || "confirm failed" });
  }
});

export default router;
