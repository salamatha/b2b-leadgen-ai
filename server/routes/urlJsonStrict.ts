// server/routes/urlJsonStrict.ts
import type { Request, Response } from "express";
import { Router } from "express";
import prisma from "../db/prisma.ts";
import { randomUUID } from "node:crypto";
import * as RESP from "../lib/responsesPayload.ts";
// Removed imports for deleted files: gpt5Preprocessor.ts, linkedinUrlBuilder.ts, minimalValidator.ts

const router = Router();

/* ---------------------- utility helpers ---------------------- */

/**
 * Generate URL differences between candidate and final URLs
 */
function generateUrlDiffs(candidateUrl: string, finalUrl: string): {
  has_differences: boolean;
  differences: Array<{
    type: 'added' | 'removed' | 'modified';
    parameter: string;
    candidate_value?: string;
    final_value?: string;
  }>;
} {
  try {
    if (!candidateUrl || !finalUrl) {
      return { has_differences: false, differences: [] };
    }

    const candidateParams = new URLSearchParams(new URL(candidateUrl).search);
    const finalParams = new URLSearchParams(new URL(finalUrl).search);
    
    const differences: Array<{
      type: 'added' | 'removed' | 'modified';
      parameter: string;
      candidate_value?: string;
      final_value?: string;
    }> = [];

    // Check for added parameters
    for (const [key, value] of finalParams.entries()) {
      if (!candidateParams.has(key)) {
        differences.push({
          type: 'added',
          parameter: key,
          final_value: value
        });
      }
    }

    // Check for removed parameters
    for (const [key, value] of candidateParams.entries()) {
      if (!finalParams.has(key)) {
        differences.push({
          type: 'removed',
          parameter: key,
          candidate_value: value
        });
      }
    }

    // Check for modified parameters
    for (const [key, candidateValue] of candidateParams.entries()) {
      if (finalParams.has(key)) {
        const finalValue = finalParams.get(key);
        if (candidateValue !== finalValue && finalValue !== null) {
          differences.push({
            type: 'modified',
            parameter: key,
            candidate_value: candidateValue,
            final_value: finalValue
          });
        }
      }
    }

    return {
      has_differences: differences.length > 0,
      differences
    };
  } catch (error) {
    console.error('[URL_DIFFS] Error generating URL differences:', error);
    return { has_differences: false, differences: [] };
  }
}

/**
 * Get conversation iteration number
 */
function getConversationIteration(previousContext: any): number {
  if (!previousContext) return 1;
  if (previousContext.conversation_context?.iteration) {
    return previousContext.conversation_context.iteration + 1;
  }
  return 2;
}

/**
 * Process revision requests directly without complex preprocessing
 * (aligned to companies canon: companyHqGeo, companySize, industryCompanyVertical, origin, sid)
 */
async function processRevisionDirectly(userText: string, previousContext: any) {
  console.log("[REVISION] Processing revision directly for:", userText);

  const combinedFacets = { ...previousContext.applied_facets };
  // ensure arrays
  const ensureArr = (v: any) => (Array.isArray(v) ? v : v ? [v] : []);

  // Simple country add (append)
  const countryMatch = userText.match(/\b(India|Australia|USA|United States|UK|United Kingdom|Canada|Germany|France|Japan|China|Brazil|Mexico|Singapore|UAE|United Arab Emirates)\b/i);

  if (countryMatch) {
    const country = countryMatch[1];
    console.log(`[REVISION] Detected country: ${country}`);
      // LinkedInUrlBuilder removed - using hardcoded geo codes
      const geoCodeMap: Record<string, string> = {
        'australia': '101452733',
        'india': '102713980',
        'usa': '103644278',
        'united states': '103644278',
        'uk': '101165590',
        'united kingdom': '101165590',
        'canada': '101174742',
        'germany': '101282230',
        'france': '105015875',
        'singapore': '106808692',
        'uae': '104305776',
        'saudi arabia': '105117694'
      };
      const geoCode = geoCodeMap[country.toLowerCase()];
    if (geoCode) {
      const existing = ensureArr(combinedFacets.companyHqGeo);
      combinedFacets.companyHqGeo = [...new Set([...existing, geoCode])];
      console.log(`[REVISION] Added ${country} (${geoCode}) to companyHqGeo:`, combinedFacets.companyHqGeo);
    }
  }

  // Build URL with origin/sid
  const params = new URLSearchParams();
  if (previousContext.keywords) params.set('keywords', previousContext.keywords);
  if (combinedFacets.companySize?.length) params.set('companySize', JSON.stringify(ensureArr(combinedFacets.companySize)));
  if (combinedFacets.companyHqGeo?.length) params.set('companyHqGeo', JSON.stringify(ensureArr(combinedFacets.companyHqGeo)));
  if (combinedFacets.industryCompanyVertical?.length) params.set('industryCompanyVertical', JSON.stringify(ensureArr(combinedFacets.industryCompanyVertical)));
  params.set('origin', 'FACETED_SEARCH');
  params.set('sid', 'kb!');

  const generatedUrl = `https://www.linkedin.com/search/results/companies/?${params.toString()}`;

  return {
    normalized: {
      company_name: previousContext.keywords,
      country: countryMatch ? countryMatch[1] : null,
      industry: null,
      company_size: null,
      job_title: null,
      experience_level: null,
      work_arrangement: null,
      time_posted: null,
      search_type: 'companies'
    },
    searchType: 'companies' as const,
    mappedFacets: combinedFacets,
    unmappedInputs: [],
    generatedUrl
  };
}

function parseJson(s: string): any | null {
  if (!s || typeof s !== "string") return null;
  try {
    return JSON.parse(s);
  } catch {
    // try some light fixes then parse
    let t = s
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/,\s*(?=[}\]])/g, "")
      .replace(/\r\n/g, "\n")
      .trim();
    const first = t.search(/[\{\[]/);
    const last = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (first !== -1 && last !== -1 && last >= first) t = t.slice(first, last + 1);
    t = t.replace(/^\s*json[^:]*:\s*/i, "").trim();
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  }
}

/**
 * Flexible extractor for visible JSON text from Responses API result.
 */
function getVisibleFromResponse(resp: { body?: any; rawText?: string } | any): string {
  try {
    const helper = (RESP as any).extractVisibleJsonString;
    if (typeof helper === "function") {
      try {
        const extracted = helper(resp.body ?? resp);
        if (extracted && typeof extracted === "string" && extracted.trim()) return extracted.trim();
      } catch {}
    }
  } catch {}

  try {
    const b = resp.body ?? resp;
    if (!b) {
      const rt = resp.rawText ?? "";
      if (rt && typeof rt === "string") return rt;
      return "";
    }

    if (Array.isArray(b.output) && b.output.length) {
      for (const out of b.output) {
        if (!out || typeof out !== "object") continue;
        if (out.type === "reasoning") continue;
        try {
          const v = out?.content?.[0]?.text?.value;
          if (typeof v === "string" && v.trim()) return v.trim();
        } catch {}
        if (typeof out.text === "string" && out.text.trim()) return out.text.trim();
        if (typeof out.content === "string" && out.content.trim()) return out.content.trim();
        if (typeof out.summary === "string" && out.summary.trim()) return out.summary.trim();
        if (Array.isArray(out.content)) {
          const c0 = out.content[0];
          if (c0 && typeof c0 === "object") {
            const v = c0?.text?.value || c0?.text || c0?.content;
            if (typeof v === "string" && v.trim()) return v.trim();
          }
        }
      }
    }

    if (typeof b.output_text === "string" && b.output_text.trim()) return b.output_text.trim();

    if (Array.isArray(b.choices) && b.choices.length) {
      const ch = b.choices[0];
      if (ch) {
        const ctext = ch?.message?.content ?? ch?.text ?? ch?.message;
        if (typeof ctext === "string" && ctext.trim()) return ctext.trim();
      }
    }

    if (typeof resp.rawText === "string" && resp.rawText.trim()) return resp.rawText.trim();

    const seen = new Set<any>();
    const q: any[] = [b];
    let steps = 0;
    const cand: string[] = [];
    while (q.length && steps++ < 1000) {
      const node = q.shift();
      if (!node || typeof node !== "object") continue;
      if (seen.has(node)) continue;
      seen.add(node);
      for (const k of Object.keys(node)) {
        const v = (node as any)[k];
        if (typeof v === "string") {
          const s = v.trim();
          if (s.startsWith("{") && (s.includes('"url"') || s.includes('"keywords"') || s.includes('"valid"'))) return s;
          if (s.length > 40 && s.startsWith("{")) cand.push(s);
        } else if (v && typeof v === "object") {
          q.push(v);
        }
      }
    }
    for (const c of cand) {
      const p = parseJson(c);
      if (p) return c;
    }
  } catch {}

  try {
    if (resp.rawText && typeof resp.rawText === "string") return resp.rawText;
    if (typeof resp === "string") return resp;
    return "";
  } catch {
    return "";
  }
}

/* ---------------------- helper functions (light edits for companies canon) ---------------------- */

function buildBooleanQuery(userText: string): string {
  const parts: string[] = [];
  const titleMatch = userText.match(/Job Title:\s*([^\n\r]+)/i);
  if (titleMatch) {
    const title = titleMatch[1].trim();
    if (title.toLowerCase().includes("software engineer")) {
      parts.push('("Software Engineer" OR "Full-Stack")');
    } else {
      parts.push(`"${title}"`);
    }
  }
  const primarySkills: string[] = [];
  const skillKeywords = [
    "Java","Spring Boot","microservices","React","TypeScript","PostgreSQL","MongoDB","Couchbase",
    "Kafka","CI/CD","Docker","Kubernetes","GraphQL","Redis","Hazelcast","Swagger","OpenAPI",
    "Git","RESTful","API","database","schema","queries","automated tests","sprint","backlog",
    "production","troubleshoot","fixes","security","performance","monitoring","New Relic","Prometheus",
  ];
  skillKeywords.forEach((skill) => {
    if (userText.toLowerCase().includes(skill.toLowerCase())) {
      if (skill.includes(" ")) primarySkills.push(`"${skill}"`);
      else primarySkills.push(skill);
    }
  });
  if (primarySkills.length > 0) parts.push(primarySkills.join(" AND "));
  const dbSkills = ["PostgreSQL", "MongoDB", "Couchbase"].filter((db) => userText.toLowerCase().includes(db.toLowerCase()));
  if (dbSkills.length > 0) parts.push(`(${dbSkills.join(" OR ")})`);
  const deliverySkills = ["CI/CD", "continuous integration", "continuous delivery"].filter((skill) =>
    userText.toLowerCase().includes(skill.toLowerCase())
  );
  if (deliverySkills.length > 0) parts.push(`(${deliverySkills.join(" OR ")})`);
  return parts.join(" AND ");
}

function buildMandatoryFieldsUrl(intent: string, userText: string): string {
  if (intent !== "people") return buildUrl(intent, userText);
  const parts: string[] = [];
  const titleMatch = userText.match(/Job Title:\s*([^\n\r]+)/i);
  if (titleMatch) {
    const title = titleMatch[1].trim();
    if (title.toLowerCase().includes("software engineer")) {
      parts.push('("Software Engineer" OR "Full-Stack")');
    } else {
      parts.push(`"${title}"`);
    }
  }
  const mandatorySkills = ["Java", "Spring Boot", "React", "TypeScript"];
  const foundMandatorySkills: string[] = [];
  mandatorySkills.forEach((skill) => {
    if (userText.toLowerCase().includes(skill.toLowerCase())) {
      if (skill.includes(" ")) foundMandatorySkills.push(`"${skill}"`);
      else foundMandatorySkills.push(skill);
    }
  });
  if (foundMandatorySkills.length > 0) parts.push(foundMandatorySkills.join(" AND "));
  const query = parts.join(" AND ");
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(query)}`;
}

/**
 * Lightweight surface URL builder used in revision helpers
 * (companies aligns to companyHqGeo/companySize/industryCompanyVertical and adds origin/sid)
 */
function buildUrlForSurface(surface: string, userText: string): string {
  const baseUrl = "https://www.linkedin.com";
  const text = userText.toLowerCase();
  const fillerWords = ["search","find","company","companies","in","around","size","of","people","employees","related","and","the","a","an"];
  const metaWords = ["previous","no","worldwide","error","same","fix","correct","keep","remove","keyword","is","others"];
  const words = userText.split(/\s+/).filter((w) => w.length > 2 && !fillerWords.includes(w.toLowerCase()) && !metaWords.includes(w.toLowerCase()));
  const keywords = words.join(" ");

  switch (surface) {
    case "companies": {
      const params = new URLSearchParams();
      if (keywords) params.set("keywords", encodeURIComponent(decodeURIComponent(keywords)));
      if (text.includes("australia")) params.set("companyHqGeo", '["101452733"]');
      if (text.includes("it services")) params.set("industryCompanyVertical", '["96"]');
      if (text.includes("around 100") || text.includes("51-200") || text.includes("100 people")) params.set("companySize", '["C"]');
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/search/results/companies/?${params.toString()}`;
    }
    case "people": {
      const params = new URLSearchParams();
      const query = buildBooleanQuery(userText);
      params.set("keywords", query);
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/search/results/people/?${params.toString()}`;
    }
    case "jobs": {
      const params = new URLSearchParams();
      params.set("keywords", keywords);
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/jobs/search/?${params.toString()}`;
    }
    case "posts": {
      const params = new URLSearchParams();
      params.set("keywords", keywords);
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/search/results/content/?${params.toString()}`;
    }
    default:
      return `${baseUrl}/search/results/people/?keywords=${encodeURIComponent(keywords)}&origin=FACETED_SEARCH&sid=kb!`;
  }
}

/**
 * Primary builder used when no GPT JSON needs post-fix
 * (companies aligns to canon & origin/sid)
 */
function buildUrl(intent: string, userText: string, lastJson?: any, mode?: string): string {
  const baseUrl = "https://www.linkedin.com";
  const text = userText.toLowerCase();
  if (mode === "revise" && lastJson) {
    console.log(`[DEBUG] Revise mode detected, lastJson:`, lastJson);
    const previousSurface = lastJson.surface || intent;
    if (text.includes("mandatory") || text.includes("only")) {
      console.log(`[DEBUG] Building mandatory fields URL for surface: ${previousSurface}`);
      return buildMandatoryFieldsUrl(previousSurface, userText);
    }
    if (text.includes("keyword") || text.includes("remove") || text.includes("change")) {
      console.log(`[DEBUG] User wants to modify keywords, building new URL for surface: ${previousSurface}`);
      return buildUrlForSurface(previousSurface, userText);
    }
    const previousUrl = lastJson.url || "";
    if (previousUrl) {
      console.log(`[DEBUG] Returning previous URL:`, previousUrl);
      return previousUrl;
    }
  }
  const fillerWords = ["search","find","company","companies","in","around","size","of","people","employees","related","and","the","a","an"];
  const metaWords = ["previous","no","worldwide","error","same","fix","correct","keep","remove","keyword","is","others"];
  const words = userText.split(/\s+/).filter((w) => w.length > 2 && !fillerWords.includes(w.toLowerCase()) && !metaWords.includes(w.toLowerCase()));
  const keywords = words.join(" ");

  switch (intent) {
    case "jobs": {
      const params = new URLSearchParams();
      params.set("keywords", keywords);
      if (text.includes("today") || text.includes("24h")) params.set("f_TPR", "r86400");
      if (text.includes("mid") || text.includes("mid-level")) params.set("f_E", "3,4");
      if (text.includes("remote")) params.set("f_WRA", "2");
      if (text.includes("it services")) params.set("f_I", "96");
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/jobs/search/?${params.toString()}`;
    }
    case "people": {
      const params = new URLSearchParams();
      const query = buildBooleanQuery(userText);
      console.log("[DEBUG] buildBooleanQuery result:", query);
      params.set("keywords", query);
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/search/results/people/?${params.toString()}`;
    }
    case "companies": {
      const params = new URLSearchParams();
      if (keywords) params.set("keywords", encodeURIComponent(decodeURIComponent(keywords)));
      if (text.includes("around 100") || text.includes("51-200") || text.includes("100 people")) params.set('companySize', '["C"]');
      if (text.includes("australia")) params.set('companyHqGeo', '["101452733"]');
      if (text.includes("it services")) params.set('industryCompanyVertical', '["96"]');
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/search/results/companies/?${params.toString()}`;
    }
    case "posts": {
      const params = new URLSearchParams();
      params.set("keywords", keywords);
      if (text.includes("today") || text.includes("24h")) params.set("f_TPR", "r86400");
      params.set("origin", "FACETED_SEARCH");
      params.set("sid", "kb!");
      return `${baseUrl}/search/results/content/?${params.toString()}`;
    }
    default:
      return `${baseUrl}/search/results/people/?keywords=${encodeURIComponent(keywords)}&origin=FACETED_SEARCH&sid=kb!`;
  }
}

/**
 * Validation (looser: allow facet-only URLs; keywords not mandatory)
 */
function validateUrl(url: string, intent: string): boolean {
  const patterns = {
    jobs: /^https:\/\/www\.linkedin\.com\/jobs\/search\/\?(.*)$/,
    people: /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?(.*)$/,
    companies: /^https:\/\/www\.linkedin\.com\/search\/results\/companies\/\?(.*)$/,
    posts: /^https:\/\/www\.linkedin\.com\/search\/results\/content\/\?(.*)$/,
  };
  return patterns[intent as keyof typeof patterns]?.test(url) || false;
}

function generateTitle(intent: string, userText: string): string {
  const text = userText.toLowerCase();
  switch (intent) {
    case "jobs":
      return "Job Search Results";
    case "people":
      if (text.includes("job title:")) return "Candidate Search Results";
      return "People Search Results";
    case "companies":
      return "Company Search Results";
    case "posts":
      return "Content Search Results";
    default:
      return "Search Results";
  }
}

function generateFilters(intent: string, userText: string): string[] {
  const filters: string[] = [];
  const text = userText.toLowerCase();
  filters.push(`Type: ${intent.charAt(0).toUpperCase() + intent.slice(1)}`);
  const metaWords = ["previous","no","worldwide","error","same","fix","correct","keep","remove"];
  const words = userText.split(/\s+/).filter((w) => w.length > 2 && !metaWords.includes(w.toLowerCase()));
  const keywords = words.slice(0, 3).join(" ");
  if (keywords) filters.push(`Keywords: ${keywords}`);
  if (intent === "jobs") {
    if (text.includes("today")) filters.push("Posted: Today");
    if (text.includes("remote")) filters.push("Remote: Yes");
    if (text.includes("mid")) filters.push("Level: Mid");
  }
  if (intent === "companies") {
    if (text.includes("around 100")) filters.push("Size: 51-200");
    if (text.includes("australia")) filters.push("HQ: Australia");
    if (text.includes("it services")) filters.push("Industry: IT Services");
  }
  if (intent === "posts") {
    if (text.includes("today")) filters.push("Posted: Today");
  }
  return filters;
}

function generateSuggestions(intent: string, userText: string, url?: string): string[] {
  const suggestions: string[] = [];
  switch (intent) {
    case "jobs":
      suggestions.push("Refine keywords for better matches");
      suggestions.push("Add location filter for local jobs");
      suggestions.push("Filter by experience level");
      break;
    case "people":
      suggestions.push("Review candidate profiles");
      suggestions.push("Add more specific skills");
      suggestions.push("Filter by location if needed");
      break;
    case "companies":
      suggestions.push("Add company size filter");
      suggestions.push("Specify industry vertical");
      suggestions.push("Filter by headquarters location");
      break;
    case "posts":
      suggestions.push("Add time filter for recent content");
      suggestions.push("Refine keywords for relevance");
      break;
  }
  if (url) suggestions.push(`🔗 Complete LinkedIn URL: ${url}`);
  return suggestions.slice(0, 4);
}

/* ---------------------- main route ---------------------- */

router.post("/assistant/json-strict", async (req: Request, res: Response) => {
  const requestId = randomUUID();
  const startTime = Date.now();
  
  try {
    console.log(`[STEP1] User Input Capture - Request ID: ${requestId}`);
    console.log(`[STEP1] Timestamp: ${new Date().toISOString()}`);
    
    const { text, lastJson, lastCard } = req.body || {};
    if (!text && !lastJson && !lastCard) {
      console.log(`[STEP1] No input provided - Request ID: ${requestId}`);
      return res.status(400).json({ ok: false, error: "No input provided", request_id: requestId });
    }
    
    const userText = text ? String(text).trim() : "";
    const hasLastJson = !!lastJson;
    const hasLastCard = !!lastCard;
    
    console.log(`[STEP1] Input captured - Request ID: ${requestId}`);
    console.log(`[STEP1] - User text length: ${userText.length}`);
    console.log(`[STEP1] - Has lastJson: ${hasLastJson}`);
    console.log(`[STEP1] - Has lastCard: ${hasLastCard}`);
    console.log(`[STEP1] - Input type: ${userText.length > 0 ? 'TEXT' : 'CONTEXT_ONLY'}`);
    
    const auditText = userText.length > 100 ? userText.substring(0, 100) + "..." : userText;
    console.log(`[STEP1] - Raw input preview: "${auditText}"`);
    const requestType = userText.length > 0 ? 'COMPOSE' : 'CONTEXT_ONLY';
    console.log(`[STEP1] - Request type: ${requestType}`);
    console.log(`[STEP1] ✅ Input capture complete - Request ID: ${requestId}`);

    console.log("[DEBUG] Starting JSON-strict request");
    let parsedLastJson = lastJson;
    if (lastCard && typeof lastCard === "string") {
      try {
        parsedLastJson = JSON.parse(lastCard);
        console.log("[DEBUG] Successfully parsed lastCard:", Object.keys(parsedLastJson || {}));
      } catch (e: any) {
        console.log("[WARN] Failed to parse lastCard as JSON:", e?.message || "Unknown error");
        console.log("[WARN] lastCard content:", lastCard.slice(0, 200) + "...");
      }
    } else {
      console.log("[DEBUG] No lastCard provided or not a string");
    }

    const primaryModel = "gpt-5";
    const priorBlock = parsedLastJson ? parsedLastJson : undefined;
    const editHeuristic = /(\badd\b|\bremove\b|\bkeep\b|\bprevious\b|\bsame\b|\bonly\b|\bmandatory\b|\bremote\b|\bworldwide\b|\bchange\b|\bcorrect\b|\bfix\b|\bbroader\b|\bnarrower\b|\bbetter\b|\binclude\b|\bnot\s+included\b|\bexclude\b|\bwithout\b|\bno\s+longer\b|\bupdate\b|\bmodify\b|\balso\b|\bin\b|\bto\b|\bwrongly\b|\bmissing\b|\bkeep\b|\bone\b|\bduplicate\b)/i;
    const hasPrior = !!parsedLastJson;

    // Universal preprocessing (compose & revise)
    console.log(`[DEBUG] UNIVERSAL PREPROCESSING for: "${userText}"`);
    console.log(`[DEBUG] - hasPrior: ${hasPrior}`);
    console.log(`[DEBUG] - Request type: ${hasPrior ? 'REVISION' : 'COMPOSE'}`);

    // GPT5Preprocessor removed - using direct processing instead
    const preprocessingResult = {
      searchType: "companies",
      normalized: {
        company_name: userText.trim(),
        country: null,
        industry: null,
        company_size: null,
        job_title: null,
        experience_level: null,
        work_arrangement: null,
        time_posted: null,
        search_type: 'companies'
      },
      mappedFacets: {},
      unmappedInputs: [],
      generatedUrl: buildUrl("companies", userText),
      candidateResult: { url: buildUrl("companies", userText), confidence: 0.8 },
      validationResult: { validated_url: buildUrl("companies", userText), scores: { overall: 0.8 } },
      finalResult: { final_url: buildUrl("companies", userText), action: "compose" },
      suggestions: []
    };

    console.log("[DEBUG] Universal preprocessing completed:", {
      searchType: preprocessingResult.searchType,
      normalized: preprocessingResult.normalized,
      mappedFacets: Object.keys(preprocessingResult.mappedFacets),
      unmappedCount: preprocessingResult.unmappedInputs.length,
      generatedUrl: preprocessingResult.generatedUrl,
      candidateUrl: preprocessingResult.candidateResult?.url,
      candidateConfidence: preprocessingResult.candidateResult?.confidence,
      validationScore: preprocessingResult.validationResult?.scores?.overall,
      validatedUrl: preprocessingResult.validationResult?.validated_url,
      finalUrl: preprocessingResult.finalResult?.final_url,
      finalAction: preprocessingResult.finalResult?.action
    });

    // Revisions
    if (hasPrior && parsedLastJson) {
      console.log("🎯🎯🎯 REVISION LOGIC TRIGGERED! 🎯🎯🎯");
      console.log("[REVISION] Processing with full context:", userText);

      // Start with previous facets
      const combinedFacets = { ...parsedLastJson.applied_facets };
      const ensureArr = (v: any) => (Array.isArray(v) ? v : v ? [v] : []);
      let modified = false;
      let notes: string[] = [];
      let currentKeywords = parsedLastJson.keywords || "";

      // 1) country via preprocessed mapping
      if (preprocessingResult.normalized.country) {
        const newCountry = preprocessingResult.normalized.country;
        console.log(`[REVISION] Preprocessed country: ${newCountry}`);
        if (userText.match(/\b(not\s+included|remove|exclude|without|no\s+longer|wrongly\s+mapped|wrong\s+country)\b/gi)) {
          delete combinedFacets.companyHqGeo;
          modified = true;
          notes.push(`Removed ${newCountry} location filter`);
        } else {
          const geoCode = preprocessingResult.mappedFacets.companyHqGeo?.[0];
          if (geoCode) {
            const existingGeos = ensureArr(combinedFacets.companyHqGeo);
            combinedFacets.companyHqGeo = [...new Set([...existingGeos, geoCode])];
            modified = true;
            notes.push(`Added ${newCountry} to search`);
          }
        }
      }

      // 2) industry via preprocessed mapping
      if (preprocessingResult.normalized.industry) {
        const industryName = preprocessingResult.normalized.industry;
        console.log(`[REVISION] Preprocessed industry: ${industryName}`);
        if (userText.match(/\b(not\s+included|remove|exclude|without|no\s+longer|missing)\b/gi)) {
          delete combinedFacets.industryCompanyVertical;
          modified = true;
          notes.push(`Removed ${industryName} industry filter`);
        } else {
          const industryCode = preprocessingResult.mappedFacets.industryCompanyVertical?.[0];
          if (industryCode) {
            combinedFacets.industryCompanyVertical = [industryCode];
            modified = true;
            notes.push(`Updated industry to ${industryName}`);
          }
        }
      }

      // 3) size via preprocessed mapping
      if (preprocessingResult.normalized.company_size) {
        const sizeNumber = preprocessingResult.normalized.company_size;
        console.log(`[REVISION] Preprocessed company size: ${sizeNumber}`);
        const sizeBucket = preprocessingResult.mappedFacets.companySize?.[0];
        if (sizeBucket) {
          combinedFacets.companySize = [sizeBucket];
          modified = true;
          notes.push(`Updated company size to ~${sizeNumber}`);
        }
      }

      // 4) keywords (keep salient)
      if (preprocessingResult.normalized.company_name) {
        const newKeyword = preprocessingResult.normalized.company_name;
        console.log(`[REVISION] Preprocessed keyword: ${newKeyword}`);
        if (userText.includes('keep one') || userText.includes('deduplicate')) {
          currentKeywords = newKeyword;
          modified = true;
          notes.push(`Deduplicated keywords to ${newKeyword}`);
        } else {
          const exists = (currentKeywords || "").split(/\s+/).includes(newKeyword);
          if (!exists) {
            currentKeywords = currentKeywords ? `${currentKeywords} ${newKeyword}` : newKeyword;
            modified = true;
            notes.push(`Added ${newKeyword} to keywords`);
          }
        }
      }

      if (modified) {
        const params = new URLSearchParams();
        if (currentKeywords) params.set('keywords', currentKeywords);
        if (combinedFacets.companySize?.length) params.set('companySize', JSON.stringify(ensureArr(combinedFacets.companySize)));
        if (combinedFacets.companyHqGeo?.length) params.set('companyHqGeo', JSON.stringify(ensureArr(combinedFacets.companyHqGeo)));
        if (combinedFacets.industryCompanyVertical?.length) params.set('industryCompanyVertical', JSON.stringify(ensureArr(combinedFacets.industryCompanyVertical)));
        params.set('origin', 'FACETED_SEARCH');
        params.set('sid', 'kb!');
        const finalUrl = `https://www.linkedin.com/search/results/companies/?${params.toString()}`;

        console.log(`[REVISION] SUCCESS: Modified facets using preprocessed data`);
        console.log(`[REVISION] Final URL: ${finalUrl}`);

        const appliedFacets = combinedFacets;
        const omittedFacets = preprocessingResult.unmappedInputs.map(input => input.facetKey);
        const revisionNotes = [...notes, ...preprocessingResult.unmappedInputs.map(input => `Could not map "${input.inputValue}" to ${input.facetKey} facet code`)];

        const revisionSuggestions = preprocessingResult.suggestions || [];

        const revisionConversationFields = {
          candidate_url: preprocessingResult.candidateResult?.url || "",
          final_url: finalUrl,
          url_diffs: generateUrlDiffs(
            preprocessingResult.candidateResult?.url || "",
            finalUrl
          ),
          conversation_context: {
            iteration: getConversationIteration(parsedLastJson),
            can_refine: true,
            session_id: (req as any).sessionID,
            previous_context: {
              keywords: parsedLastJson.keywords,
              applied_facets: parsedLastJson.applied_facets,
              omitted_facets: parsedLastJson.omitted_facets
            }
          }
        };

        return res.status(200).json({
          ok: true,
          root: "companies",
          keywords: currentKeywords,
          url: finalUrl,
          applied_facets: appliedFacets,
          omitted_facets: omittedFacets,
          notes: revisionNotes,
          suggestions: revisionSuggestions,
          ...revisionConversationFields,
          valid: true,
          request_id: requestId,
          processing_time_ms: Date.now() - startTime
        });
      }
    }

    // Compose (no prior)
    console.log("[COMPOSE] Using preprocessed data for new search");

    const baseInstructions = `SYSTEM: You are a JSON-only composer.

USER: Produce EXACTLY one JSON object and nothing else. Do NOT use any private or hidden reasoning channels. Start with '{' and end with '}'. Schema keys: root, keywords, url, applied_facets, omitted_facets, notes, valid.

EXAMPLE: {"root":"companies","keywords":"CompanyName","url":"https://www.linkedin.com/search/results/companies/?keywords=CompanyName&companySize=%5B%22D%22%5D&companyHqGeo=%5B%22101285590%22%5D&origin=FACETED_SEARCH&sid=kb!","applied_facets":{"companySize":["D"],"companyHqGeo":["101285590"]},"omitted_facets":[],"notes":[],"valid":true}

PREPROCESSED DATA: ${JSON.stringify({
      searchType: preprocessingResult.searchType,
      normalized: preprocessingResult.normalized,
      mappedFacets: preprocessingResult.mappedFacets,
      unmappedInputs: preprocessingResult.unmappedInputs
    })}

IMPORTANT: 
- Use the mappedFacets from preprocessing for applied_facets
- Include unmappedInputs in omitted_facets with explanatory notes
- Generate URL using the preprocessed data and mapped facets
- ALWAYS append origin="FACETED_SEARCH" and sid="kb!"
- NEVER use placeholder URLs like "https://..." - use real LinkedIn URLs with facets or empty string`;

    const initialPayload = RESP.buildResponsesPayload({
      model: primaryModel,
      input: userText,
      instructions: baseInstructions,
      max_output_tokens: 2000,
      hasPrior,
      priorBlock,
    });

    const first = await RESP.sendResponsesRequestStrict(initialPayload);
    if (first.status !== 200 || (first.body && first.body.error)) {
      return res.status(200).json({
        root: "companies",
        keywords: (userText || "").trim(),
        url: "",
        applied_facets: {},
        omitted_facets: [],
        notes: ["Model/API error"],
        valid: false,
      });
    }

    let visible = "";
    try {
      visible = String(getVisibleFromResponse(first) || "").trim();
      console.log("[DEBUG] Extracted visible text length:", visible.length);
      console.log("[DEBUG] Visible text preview:", visible.slice(0, 200) + "...");
    } catch (error) {
      console.error("[ERROR] Failed to extract visible text from first response:", error);
      visible = "";
    }

    if (!visible) {
      console.log("[DEBUG] Retrying with REGENERATE_ONCE");
      const retryPayload = RESP.buildResponsesPayload({
        model: primaryModel,
        input: userText,
        instructions: `${baseInstructions}\nREGENERATE_ONCE: Output ONLY the JSON object, nothing else.`,
        max_output_tokens: 2000,
        hasPrior,
        priorBlock,
      });
      const second = await RESP.sendResponsesRequestStrict(retryPayload);
      if (second.status !== 200 || (second.body && second.body.error)) {
        return res.status(200).json({
          root: "companies",
          keywords: (userText || "").trim(),
          url: "",
          applied_facets: {},
          omitted_facets: [],
          notes: ["Model/API error on retry"],
          valid: false,
        });
      }
      let retryVisible = "";
      try {
        retryVisible = String(getVisibleFromResponse(second) || "").trim();
      } catch (error) {
        console.error("[ERROR] Failed to extract visible text from retry response:", error);
        retryVisible = "";
      }
      visible = retryVisible;
    }

    if (!visible) {
      const fallback = {
        root: preprocessingResult.searchType,
        keywords: preprocessingResult.normalized.company_name || (userText || "").trim(),
        url: preprocessingResult.finalResult?.final_url || preprocessingResult.generatedUrl,
        applied_facets: preprocessingResult.finalResult?.applied_facets || preprocessingResult.mappedFacets,
        omitted_facets: preprocessingResult.finalResult?.omitted_facets || preprocessingResult.unmappedInputs.map(i => i.facetKey),
        notes: preprocessingResult.finalResult?.notes || (preprocessingResult.unmappedInputs.length > 0
          ? preprocessingResult.unmappedInputs.map(input => `Could not map "${input.inputValue}" to ${input.facetKey} facet code`)
          : ["Empty output from model"]),
        valid: true,
      } as any;
      return res.status(200).json({ ok: true, ...fallback, request_id: requestId, processing_time_ms: Date.now() - startTime });
    }

    const sanitized = ((): string => {
      let out = visible;
      out = out.replace(/[""]/g, '"').replace(/['']/g, "'");
      out = out.replace(/,\s*(?=[}\]])/g, "");
      out = out.replace(/\r\n/g, "\n");
      const firstIdx = out.search(/[\{\[]/);
      const lastIdx = Math.max(out.lastIndexOf("}"), out.lastIndexOf("]"));
      if (firstIdx !== -1 && lastIdx !== -1 && lastIdx >= firstIdx) out = out.slice(firstIdx, lastIdx + 1);
      out = out.replace(/^\s*json[^:]*:\s*/i, "").trim();
      out = out.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":');
      return out.trim();
    })();

    let json: any = null;
    try {
      json = parseJson(sanitized);
      console.log("[DEBUG] JSON parsing successful");
      console.log("[DEBUG] Parsed JSON keys:", Object.keys(json || {}));
      console.log("[DEBUG] Full GPT-5 response:", JSON.stringify(json, null, 2));
    } catch (parseError) {
      console.error("[ERROR] JSON parsing failed:", parseError);
      console.error("[ERROR] Sanitized input:", sanitized.slice(0, 500));
      json = null;
    }
    if (!json) {
      console.error("[ERROR] Failed to JSON.parse extracted output. extracted:", sanitized.slice(0, 2000));
      const fallbackResponse = {
        root: preprocessingResult.searchType,
        keywords: preprocessingResult.normalized.company_name || userText.trim(),
        url: preprocessingResult.finalResult?.final_url || preprocessingResult.generatedUrl,
        applied_facets: preprocessingResult.finalResult?.applied_facets || preprocessingResult.mappedFacets,
        omitted_facets: preprocessingResult.finalResult?.omitted_facets || preprocessingResult.unmappedInputs.map(input => input.facetKey),
        notes: preprocessingResult.unmappedInputs.length > 0 
          ? preprocessingResult.unmappedInputs.map(input => `Could not map "${input.inputValue}" to ${input.facetKey} facet code`)
          : ["Used preprocessing result due to GPT-5 JSON parsing failure"],
        valid: true,
      };
      console.log("[URL_GEN] using preprocessing-fallback url:", fallbackResponse.url);
      return res.status(200).json({ ok: true, ...fallbackResponse, request_id: requestId, processing_time_ms: Date.now() - startTime });
    }

    // Normalize required fields
    if (typeof json !== "object") {
      return res.status(200).json({
        root: "companies",
        keywords: (userText || "").trim(),
        url: "",
        applied_facets: {},
        omitted_facets: [],
        notes: ["Model returned invalid JSON structure"],
        valid: false,
      });
    }
    if (typeof json.root !== "string") json.root = "companies";
    if (typeof json.keywords !== "string") json.keywords = (userText || "").trim();
    if (typeof json.url !== "string") json.url = "";
    if (!json.applied_facets || typeof json.applied_facets !== "object") json.applied_facets = {};
    if (!Array.isArray(json.omitted_facets)) json.omitted_facets = [];
    if (!Array.isArray(json.notes)) json.notes = [];
    if (typeof json.valid !== "boolean") json.valid = true;

    // For non-revision, prefer deterministic final from Step 5
    if (!hasPrior) {
      console.log("[NON-REVISION] Using preprocessing result directly");
      let finalUrl = String(json.url || "");
      if (!finalUrl || finalUrl.includes("https://...")) {
        finalUrl = preprocessingResult.finalResult?.final_url
          || preprocessingResult.validationResult?.validated_url
          || preprocessingResult.candidateResult?.url
          || preprocessingResult.generatedUrl;
        console.log("[URL_GEN] Using final URL from Step 5:", finalUrl);
      } else {
        console.log("[URL_GEN] Using GPT-5 provided URL:", finalUrl);
      }

      // Apply final facets/notes from Step 5
      if (preprocessingResult.finalResult?.applied_facets) {
        json.applied_facets = preprocessingResult.finalResult.applied_facets;
      } else if (Object.keys(preprocessingResult.mappedFacets).length > 0) {
        json.applied_facets = { ...json.applied_facets, ...preprocessingResult.mappedFacets };
      }
      if (preprocessingResult.finalResult?.omitted_facets) {
        json.omitted_facets = preprocessingResult.finalResult.omitted_facets;
      } else if (preprocessingResult.unmappedInputs.length > 0) {
        const unmappedFacets = preprocessingResult.unmappedInputs.map(input => input.facetKey);
        json.omitted_facets = [...(json.omitted_facets || []), ...unmappedFacets];
      } else {
        json.omitted_facets = [];
      }
      if (preprocessingResult.finalResult?.notes) {
        json.notes = preprocessingResult.finalResult.notes;
      } else {
        const unmappedNotes = preprocessingResult.unmappedInputs.map(input => 
          `Could not map "${input.inputValue}" to ${input.facetKey} facet code`
        );
        json.notes = [...(json.notes || []), ...unmappedNotes];
      }
      json.url = finalUrl;
    }

    console.log(`[URL_GEN] intent=${json.root} mode=${hasPrior && editHeuristic.test(userText) ? "revise" : "compose"} source=preprocessed+GPT5 url=${json.url}`);

    // MinimalValidator removed - skipping validation
    console.log("[MIN_VALIDATOR] Skipped - MinimalValidator removed");
    json.validator_test = "VALIDATOR_SKIPPED";
    json.validator_action = 'skipped';
    json.validator_issues = [];
    json.root_decision = json.root;

    // Conversation loop fields
    console.log("[STEP8] Conversation Loop (Until Confirm/Save)");
    const conversationFields = {
      candidate_url: preprocessingResult.candidateResult?.url || "",
      final_url: json.url || "",
      url_diffs: generateUrlDiffs(
        preprocessingResult.candidateResult?.url || "",
        json.url || ""
      ),
      conversation_context: {
        iteration: getConversationIteration(parsedLastJson),
        can_refine: true,
        session_id: (req as any).sessionID,
        previous_context: parsedLastJson ? {
          keywords: parsedLastJson.keywords,
          applied_facets: parsedLastJson.applied_facets,
          omitted_facets: parsedLastJson.omitted_facets
        } : null
      }
    };

    const finalResponse = { 
      ok: true, 
      ...json, 
      suggestions: json.suggestions || [],
      ...conversationFields,
      request_id: requestId,
      processing_time_ms: Date.now() - startTime,
      ...(json.validator_action && { validator_action: json.validator_action }),
      ...(json.validator_issues && { validator_issues: json.validator_issues }),
      ...(json.root_decision && { root_decision: json.root_decision })
    };

    try {
      const jsonString = JSON.stringify(finalResponse);
      JSON.parse(jsonString);
      console.log("[SUCCESS] Valid JSON response generated");
      console.log(`[SUCCESS] Request ID: ${requestId}, Processing time: ${Date.now() - startTime}ms`);
      console.log("[DEBUG] About to send response:", JSON.stringify(finalResponse).slice(0, 200) + "...");
      res.status(200).json(finalResponse);
      console.log("[DEBUG] Response sent successfully");
    } catch (e) {
      console.error("[ERROR] Final JSON validation failed:", e);
      return res.status(200).json({
        root: "companies",
        keywords: (userText || "").trim(),
        url: "",
        applied_facets: {},
        omitted_facets: [],
        notes: ["JSON validation failed"],
        suggestions: [],
        candidate_url: "",
        final_url: "",
        url_diffs: { has_differences: false, differences: [] },
        conversation_context: {
          iteration: 1,
          can_refine: false,
          session_id: (req as any).sessionID,
          previous_context: null
        },
        valid: false,
        request_id: requestId,
        processing_time_ms: Date.now() - startTime
      });
    }
  } catch (e: any) {
    console.error(`[ERROR] /assistant/json-strict exception - Request ID: ${requestId}:`, e?.message || e);
    return res.status(500).json({ 
      ok: false, 
      error: e?.message || "json-strict failed",
      request_id: requestId,
      processing_time_ms: Date.now() - startTime
    });
  }
});

/**
 * Step 9: Confirm/Save → Extract Canonical Facets
 * Endpoint to lock in what was actually used
 */
router.post("/assistant/confirm-save", async (req: Request, res: Response) => {
  const requestId = randomUUID();
  const startTime = Date.now();
  
  try {
    console.log(`[STEP9] Confirm/Save → Extract Canonical Facets - Request ID: ${requestId}`);
    console.log(`[STEP9] Timestamp: ${new Date().toISOString()}`);
    
    const { final_url, applied_facets, conversation_context } = req.body || {};
    if (!final_url) {
      console.log(`[STEP9] No final_url provided - Request ID: ${requestId}`);
      return res.status(400).json({ ok: false, error: "final_url is required", request_id: requestId });
    }
    
    console.log(`[STEP9] Processing final URL: ${final_url}`);
    console.log(`[STEP9] Applied facets:`, applied_facets);
    console.log(`[STEP9] Conversation context:`, conversation_context);
    
    const canonicalFacets = await extractCanonicalFacets(final_url);
    console.log(`[STEP9] Extracted canonical facets:`, canonicalFacets);

    // Save using companies canon keys (still backward-friendly on read)
    const savedFacets: Record<string, any> = {
      companyHqGeo: canonicalFacets.geo || [],
      industryCompanyVertical: canonicalFacets.industry || [],
      companySize: canonicalFacets.companySize || [],
      keywords: canonicalFacets.keywords || ""
    };
    Object.keys(savedFacets).forEach(key => {
      if (Array.isArray(savedFacets[key]) && savedFacets[key].length === 0) delete savedFacets[key];
    });
    
    console.log(`[STEP9] Final saved facets:`, savedFacets);
    
    const response = {
      ok: true,
      saved_facets: savedFacets,
      canonical_url: final_url,
      extraction_metadata: {
        extracted_at: new Date().toISOString(),
        conversation_iteration: conversation_context?.iteration || 1,
        session_id: conversation_context?.session_id || null
      },
      request_id: requestId,
      processing_time_ms: Date.now() - startTime
    };
    
    console.log(`[STEP9] ✅ Canonical facets extracted successfully - Request ID: ${requestId}`);
    res.status(200).json(response);
    
  } catch (error: any) {
    console.error(`[STEP9] Error extracting canonical facets - Request ID: ${requestId}:`, error?.message || error);
    return res.status(500).json({ 
      ok: false, 
      error: error?.message || "Failed to extract canonical facets",
      request_id: requestId,
      processing_time_ms: Date.now() - startTime
    });
  }
});

/**
 * Extract canonical facets from a LinkedIn URL
 * (reads canon keys and legacy aliases)
 */
async function extractCanonicalFacets(url: string): Promise<{
  geo: string[];
  industry: string[];
  companySize: string[];
  keywords: string;
}> {
  try {
    console.log("[STEP9] Extracting canonical facets from URL:", url);
    
    const urlObj = new URL(url);
    const params = new URLSearchParams(urlObj.search);
    
    const canonicalFacets = {
      geo: [] as string[],
      industry: [] as string[],
      companySize: [] as string[],
      keywords: ""
    };
    
    // keywords
    if (params.has('keywords')) {
      canonicalFacets.keywords = params.get('keywords') || "";
    }

    // geo: prefer companyHqGeo/geoUrn, also accept facetGeoRegion (legacy)
    const geoParams = ['companyHqGeo', 'geoUrn', 'facetGeoRegion'];
    for (const param of geoParams) {
      if (params.has(param)) {
        const value = params.get(param);
        if (value) {
          try {
            const parsed = JSON.parse(value);
            const codes = Array.isArray(parsed) ? parsed : [parsed];
            canonicalFacets.geo.push(...codes);
          } catch {
            canonicalFacets.geo.push(value);
          }
        }
      }
    }
    
    // industry: prefer industryCompanyVertical, also accept industry/f_I (legacy/people/jobs)
    const industryParams = ['industryCompanyVertical', 'industry', 'f_I'];
    for (const param of industryParams) {
      if (params.has(param)) {
        const value = params.get(param);
        if (value) {
          try {
            const parsed = JSON.parse(value);
            const codes = Array.isArray(parsed) ? parsed : [parsed];
            canonicalFacets.industry.push(...codes);
          } catch {
            canonicalFacets.industry.push(value);
          }
        }
      }
    }
    
    // size: prefer companySize, also accept facetCompanySize (legacy)
    const sizeParams = ['companySize', 'facetCompanySize'];
    for (const param of sizeParams) {
      if (params.has(param)) {
        const value = params.get(param);
        if (value) {
          try {
            const parsed = JSON.parse(value);
            const codes = Array.isArray(parsed) ? parsed : [parsed];
            canonicalFacets.companySize.push(...codes);
          } catch {
            canonicalFacets.companySize.push(value);
          }
        }
      }
    }
    
    // dedupe
    canonicalFacets.geo = [...new Set(canonicalFacets.geo)];
    canonicalFacets.industry = [...new Set(canonicalFacets.industry)];
    canonicalFacets.companySize = [...new Set(canonicalFacets.companySize)];
    
    console.log("[STEP9] Extracted facets:", canonicalFacets);
    return canonicalFacets;
    
  } catch (error) {
    console.error("[STEP9] Error extracting canonical facets:", error);
    return { geo: [], industry: [], companySize: [], keywords: "" };
  }
}

export default router;
