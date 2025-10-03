// server/lib/responsesPayload.ts
import type { RequestInit } from 'node-fetch';

/**
 * Robust Responses API helper tuned for gpt-5 json_object outputs.
 * Exports:
 *  - stripUnsupportedRecursive(obj)
 *  - buildResponsesPayload(opts)
 *  - sendResponsesRequestStrict(payload) -> { status, body, rawText, visibleText, visibleFoundAt }
 *  - extractVisibleTextFromResponsesApi(resp) -> { text, foundAt }
 */
// --- existing exports above ---

// ✅ Backwards-compat alias (so old code keeps working)
// --- add or replace with this function in server/lib/responsesPayload.ts ---

/**
 * Extract the visible JSON text the Responses API returned.
 * Always returns a string (possibly empty). Robust to multiple output shapes:
 * - body.output_text (string)
 * - body.output -> array of { type, content: [ { type:'output_text', text } , ... ] }
 * - body.output -> entries of type 'message' with content array (content[*].text)
 * - body.choices[] (fallback, join .text)
 * - raw text fallback: if argument is string, return it
 */
// add/replace in server/lib/responsesPayload.ts (or the helper file)
export function extractVisibleJsonString(resp: any): string {
    try {
      if (!resp) return '';
  
      // If raw string was passed in
      if (typeof resp === 'string') return resp.trim();
  
      // 1) top-level output_text
      if (typeof resp.output_text === 'string' && resp.output_text.trim()) {
        return resp.output_text.trim();
      }
  
      // 2) standard output array
      if (Array.isArray(resp.output) && resp.output.length) {
        // Prefer message entries with content that includes output_text
        for (const entry of resp.output) {
          if (!entry) continue;
  
          // Newer Responses uses entry.type === 'message' with entry.content[]
          if (entry.type === 'message' && Array.isArray(entry.content)) {
            for (const c of entry.content) {
              // content items may be objects like { type:'output_text', text: '...' }
              if (!c) continue;
              if (c.type === 'output_text' && typeof c.text === 'string' && c.text.trim()) {
                return c.text.trim();
              }
              // Sometimes nested like c.text.value
              if (c.type === 'output_text' && c.text && typeof c.text.value === 'string' && c.text.value.trim()) {
                return c.text.value.trim();
              }
              // Some content items store full text in .text property directly
              if (typeof c.text === 'string' && c.text.trim()) return c.text.trim();
            }
          }
  
          // Generic content array handling
          if (Array.isArray(entry.content)) {
            const chunks: string[] = [];
            for (const c of entry.content) {
              if (!c) continue;
              if (typeof c === 'string' && c.trim()) chunks.push(c.trim());
              else if (typeof c.text === 'string' && c.text.trim()) chunks.push(c.text.trim());
              else if (c.text && typeof c.text.value === 'string' && c.text.value.trim()) chunks.push(c.text.value.trim());
              else if (c.type === 'output_text' && typeof c.text === 'string' && c.text.trim()) chunks.push(c.text.trim());
            }
            if (chunks.length) return chunks.join('\n').trim();
          }
  
          // legacy direct text field
          if (typeof entry.text === 'string' && entry.text.trim()) {
            return entry.text.trim();
          }
  
          // fallback: entry.content.text
          if (entry.content && typeof entry.content === 'object' && typeof entry.content.text === 'string' && entry.content.text.trim()) {
            return entry.content.text.trim();
          }
        }
      }
  
      // 3) choices array (older models)
      if (Array.isArray(resp.choices) && resp.choices.length) {
        for (const c of resp.choices) {
          if (!c) continue;
          if (typeof c.text === 'string' && c.text.trim()) return c.text.trim();
          if (c.message && typeof c.message.content === 'string' && c.message.content.trim()) return c.message.content.trim();
        }
      }
  
      // 4) message top-level
      if (resp.message && Array.isArray(resp.message.content)) {
        for (const c of resp.message.content) {
          if (!c) continue;
          if (typeof c.text === 'string' && c.text.trim()) return c.text.trim();
          if (c.type === 'output_text' && typeof c.text === 'string' && c.text.trim()) return c.text.trim();
        }
      }
  
      // 5) As a last attempt, search any string fields for embedded JSON
      // Build candidate text from common fields
      const candParts: string[] = [];
      function collectStrings(obj: any) {
        if (!obj) return;
        if (typeof obj === 'string') { candParts.push(obj); return; }
        if (Array.isArray(obj)) { for (const it of obj) collectStrings(it); return; }
        if (typeof obj === 'object') {
          for (const k of Object.keys(obj)) collectStrings(obj[k]);
        }
      }
      collectStrings(resp);
      const candidate = candParts.join('\n').trim();
      if (!candidate) return '';
  
      // If candidate looks like JSON (contains '{' and '}' or '[' and ']'), extract first JSON object/array via regex
      const jsonMatch = extractFirstJsonSubstring(candidate);
      if (jsonMatch) return jsonMatch.trim();
  
      // else return candidate (may be non-JSON), but always return string
      return candidate;
    } catch (e) {
      return '';
    }
  }
  
  /**
   * Extract the first top-level JSON object or array substring from a larger string.
   * Returns the substring or null if none found.
   */
  function extractFirstJsonSubstring(s: string): string | null {
    if (!s || typeof s !== 'string') return null;
  
    // Try naive approach: find first '{' or '[' then parse progressively to find matching bracket
    const startIdx = s.search(/[\{\[]/);
    if (startIdx === -1) return null;
  
    const open = s[startIdx];
    const close = open === '{' ? '}' : ']';
    let depth = 0;
    let inString = false;
    let escape = false;
  
    for (let i = startIdx; i < s.length; i++) {
      const ch = s[i];
      if (escape) { escape = false; continue; }
      if (ch === '\\') { escape = true; continue; }
      if (ch === '"' || ch === "'") {
        // toggle inString only if not escaped
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === open) depth++;
      else if (ch === close) depth--;
      if (depth === 0) {
        const candidate = s.slice(startIdx, i + 1);
        // quick JSON test
        try {
          JSON.parse(candidate);
          return candidate;
        } catch {
          // not valid JSON; continue search from next open
          const nextStart = s.slice(i + 1).search(/[\{\[]/);
          if (nextStart === -1) return null;
          return extractFirstJsonSubstring(s.slice(i + 1 + nextStart));
        }
      }
    }
    return null;
  }
  
  // Backwards-compatible exports
  export const extractVisibleText = extractVisibleJsonString;
  export default extractVisibleJsonString;
  
const UNSUPPORTED = new Set([
  'temperature', 'top_p', 'max_tokens', 'logit_bias',
  'modalities', 'reasoning', 'edit', 'prior_json', 'prior',
  // legacy names
  'response_format'
]);

export function stripUnsupportedRecursive(obj: any): void {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (UNSUPPORTED.has(key)) {
      delete obj[key];
      continue;
    }
    try { stripUnsupportedRecursive(obj[key]); } catch {}
  }
}

function redactSecrets(input: string): string {
  try {
    const key = process.env.RESPONSES_API_KEY || process.env.OPENAI_API_KEY || '';
    if (!key) return input;
    return input.split(key).join('[REDACTED_API_KEY]');
  } catch { return input; }
}

function mask(s?: string): string {
  if (!s) return '';
  if (s.startsWith('sk-')) return '[REDACTED]';
  return s.length > 12 ? `${s.slice(0,6)}...${s.slice(-6)}` : '[REDACTED]';
}

/**
 * Extract visible text from Responses API result.
 * Returns { text: string|null, foundAt: string|null }.
 * This function is intentionally defensive and logs nothing by itself.
 */
export function extractVisibleTextFromResponsesApi(resp: any): { text: string | null; foundAt: string | null } {
  try {
    if (!resp) return { text: null, foundAt: null };

    // 1) output_text top-level
    if (typeof resp.output_text === 'string' && resp.output_text.trim()) {
      return { text: resp.output_text.trim(), foundAt: 'output_text' };
    }

    // 2) output[] entries
    if (Array.isArray(resp.output)) {
      // prefer non-reasoning entries first (message, tool outputs)
      for (let i = 0; i < resp.output.length; i++) {
        const entry = resp.output[i];
        if (!entry) continue;
        // skip reasoning for first-pass
        if (entry.type === 'reasoning') continue;

        // direct text on entry
        if (typeof entry.text === 'string' && entry.text.trim()) {
          return { text: entry.text.trim(), foundAt: `output[${i}].text` };
        }

        // content[] style common in message entries
        if (Array.isArray(entry.content)) {
          for (let j = 0; j < entry.content.length; j++) {
            const c = entry.content[j];
            if (!c) continue;
            if (c?.type === 'output_text' && typeof c?.text === 'string' && c.text.trim()) {
              return { text: c.text.trim(), foundAt: `output[${i}].content[${j}]:output_text` };
            }
            if (typeof c?.text === 'string' && c.text.trim()) {
              return { text: c.text.trim(), foundAt: `output[${i}].content[${j}].text` };
            }
            if (c?.text?.value && typeof c.text.value === 'string' && c.text.value.trim()) {
              return { text: c.text.value.trim(), foundAt: `output[${i}].content[${j}].text.value` };
            }
            if (typeof c === 'string' && c.trim()) {
              return { text: c.trim(), foundAt: `output[${i}].content[${j}] (string)` };
            }
          }
        }

        // message entries sometimes have content in entry.content or entry.message
        if (entry.type === 'message' && Array.isArray(entry.content)) {
          for (let j = 0; j < entry.content.length; j++) {
            const c = entry.content[j];
            if (!c) continue;
            if (c?.type === 'output_text' && typeof c?.text === 'string' && c.text.trim()) {
              return { text: c.text.trim(), foundAt: `output[${i}].message.content[${j}]:output_text` };
            }
            if (typeof c?.text === 'string' && c.text.trim()) {
              return { text: c.text.trim(), foundAt: `output[${i}].message.content[${j}].text` };
            }
          }
        }
      }

      // second pass - allow reasoning entries (they sometimes expose visible text in summary)
      for (let i = 0; i < resp.output.length; i++) {
        const entry = resp.output[i];
        if (!entry) continue;
        if (entry.type === 'reasoning') {
          if (typeof entry.summary === 'string' && entry.summary.trim()) {
            return { text: entry.summary.trim(), foundAt: `output[${i}].summary` };
          }
          if (Array.isArray(entry.summary) && entry.summary.length) {
            const joined = entry.summary.filter(Boolean).map(String).join(' ').trim();
            if (joined) return { text: joined, foundAt: `output[${i}].summary[]` };
          }
        }
      }
    }

    // 3) choices[] (compat)
    if (Array.isArray(resp.choices) && resp.choices.length) {
      for (const ch of resp.choices) {
        if (!ch) continue;
        if (typeof ch.text === 'string' && ch.text.trim()) return { text: ch.text.trim(), foundAt: 'choices[].text' };
        const msg = ch.message ?? ch.delta ?? null;
        if (msg) {
          // message.content might be array or string
          const contentArr = Array.isArray(msg.content) ? msg.content : (msg.content ? [msg.content] : []);
          for (const c of contentArr) {
            if (!c) continue;
            if (typeof c.text === 'string' && c.text.trim()) return { text: c.text.trim(), foundAt: 'choices[].message.content.text' };
          }
        }
      }
    }

    // 4) messages[] fallback
    if (Array.isArray(resp.messages) && resp.messages.length) {
      for (const m of resp.messages) {
        if (!m) continue;
        if (typeof m.text === 'string' && m.text.trim()) return { text: m.text.trim(), foundAt: 'messages[].text' };
      }
    }

    // 5) fallback: regex to extract first JSON object-looking substring
    const raw = typeof resp === 'string' ? resp : JSON.stringify(resp || '');
    const m = raw.match(/\{[\s\S]*\}/);
    if (m && m[0]) {
      const candidate = m[0].trim();
      if (candidate.length > 2) return { text: candidate, foundAt: 'raw-json-regex' };
    }

    return { text: null, foundAt: null };
  } catch {
    return { text: null, foundAt: null };
  }
}

/** Build Responses API payload tuned for gpt-5 json_object */
export function buildResponsesPayload(opts: {
  input?: any;
  instructions?: string;
  text?: string;
  model?: string;
  max_output_tokens?: number;
  hasPrior?: boolean;
  priorBlock?: any;
}): any {
  const {
    input,
    instructions,
    text,
    model = 'gpt-5',
    max_output_tokens = 800,
    hasPrior,
    priorBlock,
  } = opts || {};

  const visibleInstruction = (typeof instructions === 'string' && instructions.trim())
    ? String(instructions).trim()
    : 'Produce EXACTLY ONE JSON object. No commentary. Begin with { and end with }. Keys: root, keywords, url, applied_facets, omitted_facets, notes, valid.';

  let normalized: any = {};
  if (typeof input === 'string') normalized = { user_text: input.trim() };
  else if (Array.isArray(input)) normalized = { items: input };
  else if (input && typeof input === 'object') normalized = JSON.parse(JSON.stringify(input));
  else normalized = { user_text: String(text ?? '') };

  if (typeof text === 'string' && text.trim()) normalized._text_prompt = text.trim();

  const payload: any = {
    model,
    input: normalized, // will be converted to visible array later in sendResponsesRequestStrict
    text: { format: { type: 'json_object' } },
    instructions: visibleInstruction,
    max_output_tokens: Math.max(1, Number(max_output_tokens) || 800),
  };

  if (hasPrior && priorBlock) {
    try { payload.instructions += `\nPRIOR_RESULT_JSON: ${JSON.stringify(priorBlock)}`; } catch {}
  }

  // defensive cleanup
  delete (payload as any).modalities;
  delete (payload as any).reasoning;
  delete (payload as any).edit;
  delete (payload as any).prior_json;
  stripUnsupportedRecursive(payload);

  return payload;
}

/** Logging helper */
export function logPayloadForDebug(payload: any): void {
  try {
    const raw = JSON.stringify(payload);
    const preview = {
      model: payload?.model,
      input_keys:
        typeof payload?.input === 'string' ? ['(string-input)'] :
        Array.isArray(payload?.input) ? ['(array-input)'] :
        payload?.input ? Object.keys(payload.input) : [],
      max_output_tokens: payload?.max_output_tokens,
      text_format_present: !!(payload?.text && payload.text.format && payload.text.format.type === 'json_object'),
      instructions_length: typeof payload?.instructions === 'string' ? payload.instructions.length : 0,
    };
    console.log('[DEBUG] Outgoing GPT-5 payload preview:', JSON.stringify(preview));
    console.log('[DEBUG] Outgoing GPT-5 RAW BODY (truncated 2000 chars):', redactSecrets(raw).slice(0,2000));
    console.log('[DIAG] request_meta', JSON.stringify({
      model: payload?.model,
      text_format: payload?.text?.format?.type || null,
      max_output_tokens: payload?.max_output_tokens,
      input_length: raw.length,
    }));
  } catch {}
}

/**
 * Send payload to Responses API. Returns body and visibleText info.
 */
export async function sendResponsesRequestStrict(payload: any): Promise<{
  status: number;
  body: any;
  rawText: string;
  visibleText?: string | null;
  visibleFoundAt?: string | null;
}> {
  // clone and enforce nested text.format
  const toSend = JSON.parse(JSON.stringify(payload));
  try { delete (toSend as any).response_format; toSend.text = toSend.text || {}; toSend.text.format = { type: 'json_object' }; } catch {}
  stripUnsupportedRecursive(toSend);

  // Convert input into a single-string visible input (biases output_text/message text)
  try {
    let inputStr = '';
    if (typeof toSend.input === 'string') inputStr = toSend.input;
    else if (toSend.input == null) inputStr = '';
    else {
      const prefer = (toSend.input._text_prompt && String(toSend.input._text_prompt).trim()) || (toSend.input.user_text && String(toSend.input.user_text).trim());
      inputStr = prefer || JSON.stringify(toSend.input);
    }
    inputStr = String(inputStr).trim();

    // Build single-string input including the JSON-only directive and the user query
    const directive = 'Return exactly one JSON object (no commentary). Start with { and end with }.';
    const queryPart = inputStr || 'USER_INPUT: (no input provided)';
    toSend.input = `json object only:\n${directive}\nQUERY: ${queryPart}`;
    // Keep concise instructions too
    toSend.instructions = typeof toSend.instructions === 'string' && toSend.instructions.trim()
      ? toSend.instructions
      : 'Produce EXACTLY ONE JSON object in the output.';
    stripUnsupportedRecursive(toSend);
  } catch {}

  logPayloadForDebug(toSend);

  const url = process.env.RESPONSES_API_URL || '';
  const key = process.env.RESPONSES_API_KEY || process.env.OPENAI_API_KEY || '';

  try {
    if (!url) {
      console.error('[ERROR] RESPONSES_API_URL not set. Set RESPONSES_API_URL=https://api.openai.com/v1/responses');
      return { status: 0, body: { error: 'Invalid RESPONSES_API_URL' }, rawText: '', visibleText: null, visibleFoundAt: null };
    }
    if (url.startsWith('sk-') || url.includes('sk-')) {
      console.error('[ERROR] RESPONSES_API_URL looks like a key. Set RESPONSES_API_URL to https://api.openai.com/v1/responses and RESPONSES_API_KEY to your key.');
      console.error('[DIAG] RESPONSES_API_URL (masked):', mask(process.env.RESPONSES_API_URL));
      return { status: 0, body: { error: 'Invalid RESPONSES_API_URL' }, rawText: '', visibleText: null, visibleFoundAt: null };
    }
    new URL(url);
  } catch {
    console.error('[ERROR] RESPONSES_API_URL is not a valid URL. Set RESPONSES_API_URL=https://api.openai.com/v1/responses');
    console.error('[DIAG] RESPONSES_API_URL (masked):', mask(process.env.RESPONSES_API_URL));
    return { status: 0, body: { error: 'Invalid RESPONSES_API_URL' }, rawText: '', visibleText: null, visibleFoundAt: null };
  }

  const headers: Record<string,string> = { 'Content-Type': 'application/json' };
  if (key) headers['Authorization'] = `Bearer ${key}`;

  // final defensive strip
  stripUnsupportedRecursive(toSend);

  const init: RequestInit = { method: 'POST', headers, body: JSON.stringify(toSend) } as any;

  let res: any;
  let text = '';
  try {
    res = await fetch(url, init as any);
    text = await (res as any).text();
  } catch (e: any) {
    const msg = String(e?.message || 'network error');
    console.log(`[ERROR] Responses API returned 0 NETWORK | body: ${msg}`);
    console.log('[DIAG] output entry types: raw-text');
    return { status: 0, body: null, rawText: msg, visibleText: null, visibleFoundAt: null };
  }

  let body: any = null;
  try { body = JSON.parse(text); } catch { console.log('[DEBUG] Responses API RAW TEXT (truncated 2000 chars):', redactSecrets(text).slice(0,2000)); }

  if (!res?.ok) {
    console.log(`[ERROR] Responses API returned ${res?.status} ${res?.statusText || ''} | body: ${redactSecrets(text).slice(0,2000)}`);
  } else {
    console.log(`[INFO] Responses API returned ${res?.status}`);
  }

  // log output entry types
  try {
    const types: string[] = [];
    if (body && Array.isArray(body.output)) {
      for (const it of body.output) if (it && typeof it.type === 'string') types.push(it.type);
    } else if (body && typeof body.output_text === 'string' && body.output_text.length) types.push('output_text');
    else if (body && Array.isArray(body.choices)) types.push('choices');
    else if (!body) types.push('raw-text');
    console.log('[DIAG] output entry types:', types.join(',') || '(none)');
  } catch {}

  // Run extraction and log findings
  const { text: vis, foundAt } = extractVisibleTextFromResponsesApi(body ?? text);
  if (vis) {
    console.log(`[DIAG] extractor found visible text at: ${foundAt} (length=${vis.length})`);
  } else {
    console.log('[DIAG] extractor found no visible text');
  }

  return { status: res?.status || 0, body: body ?? text, rawText: text, visibleText: vis ?? null, visibleFoundAt: foundAt ?? null };
}
