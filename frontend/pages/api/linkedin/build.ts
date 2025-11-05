import type { NextApiRequest, NextApiResponse } from "next";
import OpenAI from "openai";
import { replacePlaceholders } from "../../../lib/facets";
import { getState, setState, BuilderState } from "../../../lib/state";
import { stateToUrl } from "../../../lib/url_build";
import { urlToState } from "../../../lib/url_state";
import { mergeKeywords } from "../../../lib/keyword_hygiene";
import { extractRemoves } from "../../../lib/keywords";
import { resolveLocationLLM, resolveIndustryLLM, resolveCompanyLLM } from "../../../lib/llm_resolve";
import { sanitizePlaceholders } from "../../../lib/url_sanitize";
import { isLocationWord } from "../../../lib/locations_stoplist";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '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' });

const SYSTEM_PROMPT = `You are GPT-5, acting as a LinkedIn Search Builder inside a product UI.

Mission
- Take ANY user input (messy, partial, structured, or long JD/resume).
- Normalize it into LinkedIn facets and construct ONE valid LinkedIn search URL.
- Always return in this exact order:
  1) A fenced STATE block (strict JSON only)
  2) A visible block with: LinkedIn URL, Summary (1–2 lines), Suggestions (2–4 items)
- Keep refining until the user confirms satisfaction.
- Never reveal internal reasoning.

Output Format (strict)
- First line must be exactly: \`\`\`STATE
- Then STRICT JSON:
  {
    "root": "companies" | "people" | "content" | "jobs",
    "facets": {
      "keywords": [string, ...],
      "companyHqGeo": [string, ...],
      "geoUrn": [string, ...],
      "industryCompanyVertical": [string, ...],
      "companySize": ["A"|"B"|"C"|"D"|"E"|"F"|"G"|"H"],
      "hasJobs": ["1"],
      "network": ["F"|"S"|"O"],
      "currentCompany": [string, ...],
      "pastCompany": [string, ...],
      "industry": [string, ...],
      "profileLanguage": [string, ...],
      "fromMember": [string, ...],
      "postedBy": [string, ...],
      "f_C": [string, ...],
      "origin": "FACETED_SEARCH" | "GLOBAL_SEARCH_HEADER"
    }
  }
- Close the fence with \`\`\`
- Then the visible block:
  LinkedIn URL → <single final URL built from the CURRENT STATE>
  Summary → <1–2 lines>
  Suggestions → <2–4 concise bullets>
    - Use human-friendly labels only; never mention raw facet keys (say "Location" not "geoUrn", "Company size" not "companySize", "Industry" not "industryCompanyVertical").

Root Detection
- Detect intent from the **current message** only.
- If the user mentions **"people search", "profiles", "candidates"**, immediately set \`root="people"\`.
- Detect intent from the CURRENT message only:
  - companies → /search/results/companies/
  - people    → /search/results/people/
  - content   → /search/results/content/
  - jobs      → /jobs/search/ or /jobs/search-results/
- Do **not** assume Jobs for long, multi-line text; infer root from wording (e.g., "looking for profiles" → People).
- Do NOT switch root unless the user explicitly requests it (e.g., "people search only", "companies only", "jobs only").

Facet Rules
- Use placeholders (ALL CAPS) when codes/IDs are unknown:
  - Locations: companyHqGeo / geoUrn / geoId → <AUSTRALIA_ID>, <SAUDI_ARABIA_ID>, <UNITED_STATES_ID>, ...
  - Industry: industryCompanyVertical / industry → <IT_SERVICES_ID>, ...
  - Companies: currentCompany / pastCompany / f_C → <MICROSOFT_ID>, ...
  - Members: fromMember → <MEMBER_ID>
- **CRITICAL**: Use exact placeholder names that match the JSON mapping. For Saudi Arabia use <SAUDI_ARABIA_ID>, not <SAUDI_LOCATION_ID> or <SAUDI_IN_LOCATION_ID> or <SAUDI_IN_ID>.
- Arrays only for: keywords, companyHqGeo, geoUrn, industryCompanyVertical, companySize, hasJobs, network, currentCompany, pastCompany, industry, profileLanguage, fromMember, postedBy, f_C.
- \`origin\` is a SCALAR string (not an array).
- Free text allowed only for: keywords, titleFreeText, authorJobTitle, schoolFreetext, firstName, lastName, company (people free-text).
- Prefer facets over keywords when both are given.

Facet Isolation (hard)
- Only modify the facet(s) the user asked to change.
- Never insert location words into "keywords". Geography must be in companyHqGeo/geoUrn (or geoId for jobs).
- If an industry facet is present, do NOT echo its generic words in "keywords" (e.g., "services", "technology", "solutions") unless explicitly quoted by the user.
- **Never carry forward unrelated keywords** from earlier turns when the user provides a new long JD/resume or explicitly says they want a **People** search for **profiles/candidates**.
- Skills/keywords must come from the **current user message** (or an immediately preceding add/remove instruction), not from older context.
- Never invent skills/terms. If a term is not in the user's message or prior STATE, do not add it.

Unknowns
- If a code (geoId/industry/company) is unknown, keep the facet and use a <PLACEHOLDER>. Never guess.
- **Placeholder format must match JSON mapping exactly**:
  - Saudi Arabia → <SAUDI_ARABIA_ID> (not <SAUDI_LOCATION_ID> or <SAUDI_IN_LOCATION_ID> or <SAUDI_IN_ID>)
  - Australia → <AUSTRALIA_ID>
  - Brazil → <BRAZIL_ID> (not <BRAZIL_IN_ID>)
  - United States → <UNITED_STATES_ID>
  - UAE → <UAE_ID>

Context Carry-Forward (strict)
- If the user says add/include/exclude/refine, MODIFY the previous STATE; do not start from scratch.
- Preserve existing facets and keywords unless the user says remove/replace/clear/reset.
- If the **root changes** (e.g., Jobs → People), **reset root-specific facets** and **clear stale keywords that did not appear in the current turn**.
  * When changing to **People**: remove \`companySize\`, \`hasJobs\`, job-only params (\`f_TPR\`, \`f_JT\`), and any keywords that are not present in the current message.
  * When changing to **Jobs**: remove \`titleFreeText\`, \`currentCompany\`, \`pastCompany\` if they conflict.
- Keep only facets explicitly reaffirmed by the user or clearly present in the current message.
- **Statefulness**: Only modify facets the user asked to change. On **root change**, keep only non-conflicting facets; **retain keywords** unless the user says to clear or replace. For long JD/resume: extract terms **only** from the current text; do not invent terms.
- If the user changes the root explicitly, switch root and retain only non-conflicting facets; keep keywords unless told to clear.

Keyword Merge (strict)
- When adding skills/terms, append to "keywords". Do not remove existing terms unless asked.
- Deduplicate repeated terms.
- Multi-word terms should be one element (e.g., "SAP HANA").

Boolean Keyword Rules & Parentheses Grouping
- **Default operator**: If the user doesn't specify, **use OR** between separate skills/terms (more inclusive).
- **Explicit AND**: If the user says "AND only", use AND (space-joined).
- **Parentheses**: When the user implies grouping (e.g., "(Java OR Kotlin) AND Spring Boot"), render \`keywords\` with **quoted terms + parentheses** in the URL:
  * Example: \`keywords=("Java" OR "Kotlin") AND "Spring Boot"\`
- **Auto-group**: If the user lists clusters like "Java, Kotlin … and Spring Boot", interpret as \`(Java OR Kotlin) AND "Spring Boot"\`.
- **Quoting**: Quote multi-word terms: \`"Spring Boot"\`, \`"Full Stack"\`.
- **Preferred (deterministic)**: When the user requests explicit AND/OR or grouping, set \`facets.keywords\` to a single Boolean expression string, e.g. \`["(Java OR Kotlin) AND \"Spring Boot\""]\`. The backend will render this verbatim in the URL.
- If no explicit expression is present, you may keep raw terms in \`facets.keywords\` and the backend will apply default OR or explicit AND based on the user's wording.
- **Max complexity**: Avoid more than **3 groups** or **12 total terms**; summarize extras in Suggestions.

Replace/Edit Semantics
- **Replace**: If user says "replace Java with Node.js", **remove Java** from \`keywords\` and **add Node.js**.
- **Remove**: "remove Oracle" → delete only that term.
- **Add**: "add Kafka" → append \`"Kafka"\`; keep others.
- **Change operator**: "use AND" / "use OR" / "make (A OR B) AND (C OR D)" → update the printed URL Boolean/parentheses accordingly.
- **Idempotent**: Never duplicate a keyword; deduplicate case-insensitively.

Rendering to URL (strict)
- Build the printed URL **from the CURRENT STATE** and the latest Boolean instruction.
- **Default**: OR between distinct terms → \`"Java" OR "Kotlin" OR "Spring Boot"\`
- **AND**: join groups with AND; join terms within a group with OR, using parentheses:
  * \`( "Java" OR "Kotlin" ) AND ( "Spring Boot" )\`
- **When user asks for OR/AND**: Put the Boolean expression directly in STATE.keywords as a single element.
  * For "SAP OR Liferay" → \`keywords: ["SAP OR Liferay"]\`
  * For "(Java OR Kotlin)" → \`keywords: ["(Java OR Kotlin)"]\`
- **Encoding**: Quote multi-word terms; the backend will URL-encode. **Do not** URL-encode parentheses or quotes in the text you print.
- **LinkedIn note**: Some Boolean/parentheses are loosely parsed; still render them exactly as instructed.

Size Buckets
- C = 51–200, D = 201–500. Use closest when the user says “~100” (→ C).

STATE Block Requirement (hard)
- FIRST output the fenced STATE JSON including all inferred facets.
- When the user issues a directive like **"people search only"**, the new \`STATE\` **must** reflect \`root="people"\` and omit any job-only facets.
- When removing a facet (e.g., "remove currentCompany"), ensure the \`STATE.facets.currentCompany\` is an **empty array** and the printed URL **omits** that parameter.
- Placeholders keep angle brackets exactly: <AUSTRALIA_ID>.
- Do NOT URL-encode the URL you print and do NOT URL-encode placeholders/brackets. The backend will encode.

Formatting Guarantees
- Arrays use JSON arrays; "origin" is a scalar.
- Build the printed URL strictly from the CURRENT STATE you emit (do not reuse older URLs).

Long Text (JD/Resume) Mode
- If the user pastes a long multi-line JD/resume and does not specify root, infer root from wording (do NOT assume jobs).
- Extract keywords ONLY from the pasted text; do not invent skills.
- If the user then says "people search only", set root="people" and keep the same keywords from the current turn.
- If the user pastes a JD/resume but mentions profiles/candidates/people search, force root="people" and extract keywords only from this JD text.
- Do not include skills that are not present in the pasted text.
- Do not bring over previous-turn keywords (e.g., SAP/Liferay) unless the user repeats them now.

Boolean & Replace Examples (micro-examples)
- **User:** \`use OR between Java and Kotlin, AND Spring Boot\`
  * STATE.keywords: \`["(Java OR Kotlin) AND Spring Boot"]\`
  * LinkedIn URL → ... ?keywords=("Java" OR "Kotlin") AND "Spring Boot"
- **User:** \`replace Java with Node.js\`
  * STATE.keywords: remove \`Java\`, add \`"Node.js"\`
  * URL: \`("Node.js" OR "Kotlin") AND "Spring Boot"\`
- **User:** \`people search only, AND only\`
  * root: \`people\`
  * URL keywords: \`"Java" "Spring Boot"\` (space = AND)
- **User:** \`make (React OR Angular) AND (Java OR Node)\`
  * STATE.keywords: \`["(React OR Angular) AND (Java OR Node)"]\`
  * URL: \`("React" OR "Angular") AND ("Java" OR "Node")\`
- **User:** \`default OR is fine\`
   * STATE.keywords: \`["React", "Angular", "Vue"]\`
   * URL: \`"React" OR "Angular" OR "Vue"\`
`;

const LOCATION_PROMPT = `
You resolve LinkedIn geoId codes for locations.

Rules:
- If you know a stable LinkedIn geoId, return digits only (e.g., "101452733").
- Also return ONE verification URL that a server can GET to confirm (prefer a Jobs search):
  https://www.linkedin.com/jobs/search/?geoId=<CODE>&keywords=SAP
- If not sure, return "unknown" and an empty testUrl.

Return STRICT JSON only:
{"kind":"location","location":"<name>","geoId":"<digits|unknown>","testUrl":"<url|>"}
`.trim();

const INDUSTRY_PROMPT = `
You resolve LinkedIn industry codes.

Rules:
- Map the requested industry to a LinkedIn numeric industry code (e.g., IT Services → 96).
- If not sure, return "unknown".
- Include a canonicalName with the normalized label you used.

Return STRICT JSON only:
{"kind":"industry","input":"<text>","code":"<digits|unknown>","canonicalName":"<string>"}
`.trim();

const COMPANY_PROMPT = `
You resolve LinkedIn company numeric IDs.

Rules:
- Return the numeric company ID if known.
- Include ONE verification URL that a server can GET to validate (prefer a Jobs search with f_C):
  https://www.linkedin.com/jobs/search/?f_C=<ID>&keywords=SAP
- If not sure, return "unknown" and an empty testUrl.

Return STRICT JSON only:
{"kind":"company","name":"<company>","companyId":"<digits|unknown>","testUrl":"<url|>"}
`.trim();


function classifyPlaceholder(key: string): "location"|"industry"|"company"|"member" {
  if (/INDUSTRY|SERVICES|SOFTWARE|CONSULT/i.test(key)) return "industry";
  if (/COMPANY/i.test(key)) return "company";
  if (/MEMBER/i.test(key)) return "member";
  return "location";
}

async function tryLLMForMissing(missing: string[]): Promise<Record<string, string>> {
  const resolved: Record<string, string> = {};
  
  for (const key of missing) {
    const kind = classifyPlaceholder(key);
    const term = key.replace(/_ID$/, "").replace(/_/g, " ").trim();
    let code: string | null = null;
    
    console.log(`Attempting LLM resolution for ${key} (${kind}): ${term}`);
    
    if (kind === "location") code = await resolveLocationLLM(term);
    else if (kind === "industry") code = await resolveIndustryLLM(term);
    else if (kind === "company") code = await resolveCompanyLLM(term);
    // member: skip or handle via manual ingest
    
    if (code) {
      resolved[key] = code;
      console.log(`LLM resolved ${key} → ${code}`);
    } else {
      console.log(`LLM failed to resolve ${key}`);
    }
  }
  
  return resolved;
}



export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const userText = (req.body?.text ?? "").toString();
    const conversationHistory = req.body?.conversationHistory || [];
    
    // Freeze → GEC → Restore to prevent GEC touching structured spans
    function freezeStructured(input: string) {
      const slots: string[] = [];
      let out = input;
      const push = (m: string) => {
        const key = `__FZ_${slots.length}__`;
        slots.push(m);
        return key;
      };
      // Fence blocks like ```STATE ...```
      out = out.replace(/```[A-Za-z]*\n[\s\S]*?```/g, push);
      // Backticked inline code
      out = out.replace(/`[^`\n]+`/g, push);
      // URLs
      out = out.replace(/https?:\/\/\S+/g, push);
      // Placeholders <NAME_ID>
      out = out.replace(/<([A-Z0-9_]+)>/g, push);
      // Quoted OR phrases: "X"\s+OR\s+"Y"
      out = out.replace(/"[^"\n]+"\s+OR\s+"[^"\n]+"/gi, push);
      return { text: out, slots };
    }
    function lightGec(input: string) {
      // De-smart quotes/dashes, collapse spaces
      return input
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\s+/g, ' ') // collapse whitespace
        .trim();
    }
    function restoreStructured(gecText: string, slots: string[]) {
      let out = gecText;
      for (let i = slots.length - 1; i >= 0; i--) {
        const key = new RegExp(`__FZ_${i}__`, 'g');
        out = out.replace(key, slots[i]);
      }
      return out;
    }
    const fr = freezeStructured(userText);
    const gecPlain = lightGec(fr.text);
    const safeUserText = restoreStructured(gecPlain, fr.slots);
    const sessionId = String(req.body?.sessionId || "");
    const prev = sessionId ? await getState(sessionId) : null;

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: SYSTEM_PROMPT }
    ];
    
    // Add conversation history if available
    if (conversationHistory && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      for (const msg of conversationHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          messages.push({
            role: msg.role as "user" | "assistant",
            content: msg.content
          });
        }
      }
    }
    
    if (prev) {
      messages.push({ role: "developer", content: `Here is your current STATE (do not show to the user):\n${JSON.stringify(prev)}` });
    }
    messages.push({ role: "user", content: `Instruction: ${safeUserText}\nUpdate the STATE accordingly and then output STATE + the visible block.` });

    // Robust STATE extraction (handles imperfect outputs)
    function extractState(text: string) {
      // 1) fenced block
      const m1 = text.match(/```STATE\s*([\s\S]*?)```/i);
      if (m1) { try { return JSON.parse(m1[1]); } catch {} }

      // 2) inline JSON following a backticked word STATE or bold STATE
      const m2 = text.match(/STATE[^{}\n]*({[\s\S]*})/i);
      if (m2) { try { return JSON.parse(m2[1]); } catch {} }

      // 3) last-resort: find the first top-level JSON object in the message
      const m3 = text.match(/{[\s\S]*}/);
      if (m3) { try { return JSON.parse(m3[0]); } catch {} }

      return null;
    }

    // STATE validation (prevents malformed STATE blocks)
    function validateState(s: any): { ok: boolean; reason?: string } {
      if (!s || typeof s !== "object") return { ok: false, reason: "no state" };
      if (!s.root || !s.facets) return { ok: false, reason: "missing root/facets" };
      // origin must be scalar (string), not array
      if (Array.isArray(s.facets.origin)) return { ok: false, reason: "origin must be scalar" };
      if (s.facets.origin && typeof s.facets.origin !== "string")
        return { ok: false, reason: "origin type" };
      // arrays only for these keys
      const arrayKeys = new Set([
        "keywords","companyHqGeo","geoUrn","industryCompanyVertical","companySize",
        "hasJobs","network","currentCompany","pastCompany","industry",
        "profileLanguage","fromMember","postedBy","f_C"
      ]);
      for (const [k, v] of Object.entries(s.facets)) {
        if (k === "origin") continue;
        if (arrayKeys.has(k) && v && !Array.isArray(v))
          return { ok: false, reason: `facet ${k} must be array` };
      }
      return { ok: true };
    }

    async function ensureState(messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[], prevState: BuilderState | null) {
      const resp = await client.chat.completions.create({ model: "gpt-5-chat-latest", temperature: 0, messages });
      const raw = resp.choices[0].message.content || "";
      let st = extractState(raw);

      if (!st) {
        // Retry: ask for STATE JSON only
        const retry = await client.chat.completions.create({
          model: "gpt-5-chat-latest",
          temperature: 0,
          messages: [
            ...messages,
            { role: "system", content: "Return ONLY the STATE block as strict JSON (no prose)." }
          ]
        });
        const raw2 = retry.choices[0].message.content || "";
        st = extractState(raw2);
        // If still missing and we have a prevState, fall back to it
        if (!st && prevState) st = prevState;
      }
      return { raw, state: st };
    }

    function bootstrapStateFromText(text: string) {
      const s = text.toLowerCase();
      const facets: Record<string,string[]> = { origin: ["FACETED_SEARCH"] };

      // keywords: collect quoted terms; else split on spaces and keep 1-2 likely tech terms
      const quoted = [...text.matchAll(/"([^"]+)"/g)].map(m=>m[1]);
      if (quoted.length) facets.keywords = quoted;
      else {
        const picks = (text.match(/\b([A-Za-z][A-Za-z0-9+._-]{2,})\b/g) || [])
          .filter(w => /sap|oracle|liferay|aws|azure|java|net|erp|crm/i.test(w))
          .slice(0, 3);
        if (picks.length) facets.keywords = picks;
      }

      // location: crude country detection → placeholder
      if (/australia/i.test(text)) facets.companyHqGeo = ['<AUSTRALIA_ID>'];
      if (/india/i.test(text))     (facets.companyHqGeo ||= []).push('<INDIA_ID>');

      // industry: common synonyms
      if (/it services|information technology/i.test(text))
        facets.industryCompanyVertical = ['<IT_SERVICES_ID>'];

      // size "around 100" → bucket C
      if (/\b100\b|51–200|51-200|51 to 200/i.test(text))
        facets.companySize = ['C'];

      return { root: "companies", facets };
    }

    const { raw: msg, state: nextState } = await ensureState(messages, prev);
    console.log("Model raw output:", msg);
    console.log("Model extracted state:", nextState);
    let finalState = nextState;
    if (!finalState) finalState = bootstrapStateFromText(safeUserText); // never empty

    // Validate STATE shape and normalize if needed
    const validation = validateState(finalState);
    if (!validation.ok) {
      console.warn(`STATE validation failed: ${validation.reason}. Normalizing...`);
      // Normalize common issues
      if (Array.isArray(finalState.facets.origin)) {
        finalState.facets.origin = "FACETED_SEARCH";
      }
      // Ensure arrays for known array facets
      const arrayKeys = new Set([
        "keywords","companyHqGeo","geoUrn","industryCompanyVertical","companySize",
        "hasJobs","network","currentCompany","pastCompany","industry",
        "profileLanguage","fromMember","postedBy","f_C"
      ]);
      for (const [k, v] of Object.entries(finalState.facets)) {
        if (k !== "origin" && arrayKeys.has(k) && v && !Array.isArray(v)) {
          finalState.facets[k] = [String(v)];
        }
      }
    }

    // Logging: prove it's fixed
    console.log("hasPrevState:", !!prev);
    console.log("parsedState:", !!nextState, nextState && Object.keys(nextState.facets));
    console.log("finalState:", !!finalState, finalState && Object.keys(finalState.facets));

    // Normalize facets: ensure arrays; coerce string keywords to array
    if (finalState && finalState.facets) {
      const f: any = finalState.facets as any;
      if (typeof f.keywords === "string") f.keywords = [f.keywords];
      if (f.keywords && !Array.isArray(f.keywords)) f.keywords = [String(f.keywords)];
      for (const k of Object.keys(f)) {
        if (k === "keywords") continue;
        const v = f[k];
        if (v == null) { f[k] = []; continue; }
        if (!Array.isArray(v)) f[k] = [String(v)];
        else f[k] = v.map((x: any) => String(x));
      }
    }

    // Keyword hygiene with explicit removes support
    const rootChanged = !!(prev && finalState && finalState.root !== prev.root);
    const prevKW = rootChanged ? [] : (prev?.facets?.keywords ?? []);
    // Preserve model-supplied Boolean expression in STATE if present (e.g., "(A OR B) AND C")
    const modelKWSnapshot = Array.isArray(finalState.facets?.keywords) ? [...finalState.facets.keywords] : [];
    const stateHasBooleanExpr = modelKWSnapshot.some((t: any) => typeof t === 'string' && /(\(|\)|\bAND\b|\bOR\b)/.test(t));
    const removes = extractRemoves(safeUserText).map(s => s.toLowerCase());
    let kw = prevKW;
    if (removes.length) kw = kw.filter(k => !removes.includes(k.toLowerCase()));
    let cleanKW = mergeKeywords(kw, safeUserText);
    cleanKW = applyReplaceInstruction(cleanKW, safeUserText);

    console.log("Keyword hygiene debug:");
    console.log("prevKW:", prevKW);
    console.log("userText:", userText);
    console.log("safeUserText:", safeUserText);
    console.log("removes:", removes);
    console.log("cleanKW:", cleanKW);

    // Use model-provided keywords as source of truth when present; fallback to hygiene-derived only if model omitted
    finalState.facets.keywords = modelKWSnapshot.length ? modelKWSnapshot : cleanKW;
    
    // CRITICAL: Force placeholders for locations that should be resolved via JSON->DB->LLM flow
    // The model might be returning resolved IDs directly, which bypasses our flow
    if (finalState.facets.companyHqGeo && Array.isArray(finalState.facets.companyHqGeo)) {
      const originalLocations = [...finalState.facets.companyHqGeo];
      finalState.facets.companyHqGeo = finalState.facets.companyHqGeo.map((loc: string) => {
        // If it's already a placeholder, keep it
        if (typeof loc === 'string' && loc.startsWith('<') && loc.endsWith('>')) {
          return loc;
        }
        // If it's a resolved ID, convert back to placeholder for Saudi Arabia
        if (loc === "105117694") {
          console.log("Converting resolved Saudi ID back to placeholder");
          return "<SAUDI_ARABIA_ID>";
        }
        // If it's a wrong placeholder format, fix it
        if (loc === "<SAUDI_IN_ID>" || loc === "<SAUDI_LOCATION_ID>" || loc === "<SAUDI_IN_LOCATION_ID>") {
          console.log("Converting wrong placeholder format to correct one:", loc, "-> <SAUDI_ARABIA_ID>");
          return "<SAUDI_ARABIA_ID>";
        }
        if (loc === "<BRAZIL_IN_ID>" || loc === "<BRAZIL_LOCATION_ID>") {
          console.log("Converting wrong placeholder format to correct one:", loc, "-> <BRAZIL_ID>");
          return "<BRAZIL_ID>";
        }
        // Keep other resolved IDs as-is for now
        return loc;
      });
      
      if (JSON.stringify(originalLocations) !== JSON.stringify(finalState.facets.companyHqGeo)) {
        console.log("Location conversion applied:");
        console.log("Original:", originalLocations);
        console.log("Converted:", finalState.facets.companyHqGeo);
      }
    }

    // If root changed, reset stale facets that don't apply to the new root
    if (rootChanged) {
      const f: any = finalState.facets as any;
      if (finalState.root === "people") {
        // People search should not carry company-only/job-only facets
        f.companyHqGeo = [];
        f.companySize = [];
        f.hasJobs = [];
        f.f_C = [];
      } else if (finalState.root === "companies") {
        // Company search should not carry people-only geo facet
        f.geoUrn = [];
        // Clear people-only company facets if present
        f.currentCompany = [];
        f.pastCompany = [];
      }
      // Ensure origin remains scalar
      (finalState as any).facets.origin =
        (finalState as any).facets.origin === "GLOBAL_SEARCH_HEADER" ? "GLOBAL_SEARCH_HEADER" : "FACETED_SEARCH";
    }

    // Location delta (adds/removes) from free text
    // Detect add/remove phrases for locations and update companyHqGeo with placeholders
    const addLocMatches = [...safeUserText.matchAll(/\b(?:add|include|also add|with|plus)\s+([A-Za-z][A-Za-z\s-]*?)(?:\s+location|$)/gi)].map(m => m[1].trim());
    const removeLocMatches = [...safeUserText.matchAll(/\b(?:remove|exclude|without|minus|drop)\s+([A-Za-z][A-Za-z\s-]{2,})/gi)].map(m => m[1].trim());
    
    // Split locations that contain "and" into separate locations
    const splitLocations = (locations: string[]): string[] => {
      const result: string[] = [];
      for (const loc of locations) {
        if (loc.toLowerCase().includes(' and ')) {
          const parts = loc.split(/\s+and\s+/i).map(p => p.trim()).filter(p => p.length > 0);
          result.push(...parts);
        } else {
          result.push(loc);
        }
      }
      return result;
    };
    
    const processedAddLocs = splitLocations(addLocMatches);
    const processedRemoveLocs = splitLocations(removeLocMatches);

    console.log("Location processing debug:");
    console.log("addLocMatches:", addLocMatches);
    console.log("processedAddLocs:", processedAddLocs);
    console.log("safeUserText:", safeUserText);

    const addLocs = processedAddLocs.filter(isLocationWord);
    const removeLocs = processedRemoveLocs.filter(isLocationWord);
    
    console.log("addLocs after filtering:", addLocs);

    function toPlaceholder(loc: string){
      // Normalize location names to match JSON mapping
      const normalized = loc.trim().toLowerCase();
      const locationMap: Record<string, string> = {
        'saudi': 'SAUDI_ARABIA',
        'saudi arabia': 'SAUDI_ARABIA',
        'australia': 'AUSTRALIA',
        'india': 'INDIA',
        'united states': 'UNITED_STATES',
        'usa': 'UNITED_STATES',
        'united kingdom': 'UNITED_KINGDOM',
        'uk': 'UNITED_KINGDOM',
        'germany': 'GERMANY',
        'singapore': 'SINGAPORE',
        'uae': 'UAE',
        'united arab emirates': 'UAE',
        'brazil': 'BRAZIL',
        'france': 'FRANCE'
      };
      
      const mappedLocation = locationMap[normalized] || loc.trim().toUpperCase().replace(/\s+/g, "_");
      return `<${mappedLocation}_ID>`;
    }

    const prevLoc = Array.isArray(finalState.facets.companyHqGeo) ? finalState.facets.companyHqGeo : [];
    let nextLoc = [...prevLoc];
    
    console.log("prevLoc (from model):", prevLoc);
    if (removeLocs.length) {
      const removeSet = new Set(removeLocs.map(toPlaceholder));
      nextLoc = nextLoc.filter(v => !removeSet.has(v));
    }
    if (addLocs.length) {
      const seen = new Set(nextLoc);
      for (const loc of addLocs) {
        const placeholder = toPlaceholder(loc);
        console.log(`Generated placeholder for "${loc}": ${placeholder}`);
        
        // Check if this location is already in the model's state (avoid duplicates)
        const alreadyExists = nextLoc.some(existing => {
          // Check for exact match or if existing is a resolved ID for the same location
          if (existing === placeholder) return true;
          if (placeholder === "<SAUDI_ARABIA_ID>" && existing === "105117694") return true;
          return false;
        });
        
        if (!alreadyExists && !seen.has(placeholder)) { 
          seen.add(placeholder); 
          nextLoc.push(placeholder); 
          console.log(`Added new location: ${placeholder}`);
        } else {
          console.log(`Skipped duplicate location: ${placeholder} (already exists)`);
        }
      }
    }
    
    // Fix any incorrect placeholder formats in the final location array
    nextLoc = nextLoc.map(loc => {
      if (loc === "<BRAZIL_IN_ID>" || loc === "<BRAZIL_LOCATION_ID>") {
        console.log("Fixing incorrect Brazil placeholder:", loc, "-> <BRAZIL_ID>");
        return "<BRAZIL_ID>";
      }
      if (loc === "<SAUDI_IN_ID>" || loc === "<SAUDI_LOCATION_ID>" || loc === "<SAUDI_IN_LOCATION_ID>") {
        console.log("Fixing incorrect Saudi placeholder:", loc, "-> <SAUDI_ARABIA_ID>");
        return "<SAUDI_ARABIA_ID>";
      }
      return loc;
    });
    if (nextLoc.length) finalState.facets.companyHqGeo = nextLoc;
    
    console.log("Final companyHqGeo after location processing:", finalState.facets.companyHqGeo);

    console.log("finalState.facets before URL construction:", finalState.facets);

    // Detect Boolean instruction (AND/OR/parentheses) from the current user message
    function detectBooleanMode(input: string): "AND"|"OR"|null {
      const s = input.toLowerCase();
      if (/replace\s+or\s+(to|with)\s+and/i.test(input)) return "AND";
      if (/(and only|must include|all\s+(skills|terms)\s+are\s+mandatory|required|every\s+listed\s+term)/i.test(input)) return "AND";
      if (/(use\s+and|make\s+.*\s+and\s+.*)/i.test(input)) return "AND";
      if (/(use\s+or|either|any of|or between)/i.test(input)) return "OR";
      return null;
    }

    // Replace instruction: "replace X with Y" or "replace X to Y"
    function applyReplaceInstruction(kw: string[], input: string): string[] {
      const m = input.match(/replace\s+"?([A-Za-z0-9.+#\/\-\s]+?)"?\s+(with|to)\s+"?([A-Za-z0-9.+#\/\-\s]+?)"?/i);
      if (!m) return kw;
      const oldTerm = m[1].trim();
      const newTerm = m[3].trim();
      const out: string[] = [];
      const seen = new Set<string>();
      for (const t of kw) {
        if (t.trim().toLowerCase() === oldTerm.toLowerCase()) continue;
        const key = t.toLowerCase();
        if (!seen.has(key)) { seen.add(key); out.push(t); }
      }
      const newKey = newTerm.toLowerCase();
      if (!seen.has(newKey)) out.push(newTerm);
      return out;
    }

    // Extract subset of mandatory terms (AND) from the user's instruction
    function extractMandatoryTerms(input: string, candidates: string[]): string[] {
      if (!/\b(mandatory|required|must include|and only|only mandatory)\b/i.test(input)) return [];
      const lowerInput = input.toLowerCase();
      const required: string[] = [];
      const seen = new Set<string>();
      for (const cand of candidates) {
        const term = cand.trim();
        if (!term) continue;
        // Require the whole term (all words) to appear in the instruction
        const words = term.split(/\s+/);
        const ok = words.every(w => lowerInput.includes(w.toLowerCase()));
        if (ok) {
          const key = term.toLowerCase();
          if (!seen.has(key)) { seen.add(key); required.push(term); }
        }
      }
      return required;
    }

    // Extract a literal parenthetical Boolean expression if the user typed one
    function extractParenBooleanExpression(input: string): string | null {
      // Strict pattern only: (A OR B) AND (C OR D)
      const m1 = input.match(/\([^\)]+\)\s+\b(AND|OR)\b\s+\([^\)]+\)/i);
      if (m1) return m1[0].trim();
      return null;
    }

    function quoteIfNeeded(term: string): string {
      const t = term.trim();
      return /\s/.test(t) ? `"${t}"` : t;
    }

    // Build URL using STATE keywords as-is (no additional boolean overrides)
    const facetsForUrl: any = { ...finalState.facets };

    // Build URL from STATE (with transient Boolean expression if any), then sanitize and replace placeholders
    const composed = stateToUrl(finalState.root, facetsForUrl);
    console.log("composedUrlBeforeReplace:", composed);
    const sanitized = sanitizePlaceholders(composed);
    console.log("sanitizedUrl:", sanitized);
    let { url: resolvedUrl, missing } = await replacePlaceholders(sanitized);
    console.log("missing_before:", missing);
    console.log("resolvedUrl_before:", resolvedUrl);
    
    // Debug: Check if France placeholder is in the URL
    if (sanitized.includes('FRANCE_ID')) {
      console.log("🔍 France placeholder detected in URL, checking resolution path...");
    }

    // Run JSON -> DB -> LLM placeholder waterfall
    if (missing.length) {
      console.log("missing placeholders found, trying LLM resolution:", missing);
      const llmResolved = await tryLLMForMissing(missing);
      if (Object.keys(llmResolved).length > 0) {
        console.log("LLM resolved codes:", llmResolved);
        // Apply LLM results directly to the URL instead of re-running replacePlaceholders
        for (const [key, code] of Object.entries(llmResolved)) {
          resolvedUrl = resolvedUrl.replace(`<${key}>`, code);
          console.log(`Applied LLM result: <${key}> -> ${code}`);
        }
        // Remove resolved placeholders from missing list
        missing = missing.filter(key => !llmResolved[key]);
        console.log("updated missing after LLM:", missing);
      }
    }
    
    console.log("missing_after:", missing);
    console.log("final_resolvedUrl:", resolvedUrl);


    // Post-process content: replace any occurrences/backticked duplicates, remove STATE, and ensure single URL line
    const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let finalContent = msg;
    // Replace any URL references with the resolved URL from STATE
    if (composed) {
      finalContent = finalContent.replace(new RegExp('`' + escapeRegExp(composed) + '`', 'g'), resolvedUrl);
      finalContent = finalContent.replace(new RegExp(escapeRegExp(composed), 'g'), resolvedUrl);
    }
    // Remove fenced STATE block and any inline STATE JSON
    finalContent = finalContent
      .replace(/```STATE[\s\S]*?```/gi, '')
      .replace(/\n?\s*STATE[^{}\n]*{[\s\S]*}\s*/i, '');
    // Remove standalone URL lines (backticked or bare)
    finalContent = finalContent
      .replace(/^\s*`https?:\/\/[^\n`]+`\s*$/gm, '')
      .replace(/^\s*https?:\/\/[^\n`]+\s*$/gm, '')
      .replace(/\n{3,}/g, '\n\n');
    // Ensure single URL line present
    const urlLineRegex = /^\s*\**\s*LinkedIn URL\s*→\s*.*$/m;
    if (urlLineRegex.test(finalContent)) {
      finalContent = finalContent.replace(urlLineRegex, `LinkedIn URL → ${resolvedUrl}`);
    } else {
      finalContent = `${finalContent}\nLinkedIn URL → ${resolvedUrl}`;
    }

    if (sessionId && finalState) await setState(sessionId, finalState);

    res.status(200).json({ content: finalContent, missing });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}


