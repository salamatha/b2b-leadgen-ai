// lib/llm_resolve.ts
import OpenAI from "openai";
import { verifyGeoId, verifyIndustryCode, verifyCompanyId } from "./verify";
import { upsertFacet, mirrorToJson } from "./facet_store";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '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' });

export async function resolveLocationLLM(name: string): Promise<string|null> {
  const sys = `You resolve LinkedIn geoId codes for locations.

Rules:
- If you know a stable LinkedIn geoId, return digits only (e.g., "101452733").
- Also return ONE verification URL that a server can GET to confirm, preferably a Jobs search:
  https://www.linkedin.com/jobs/search/?geoId=<CODE>&keywords=SAP
- If not sure, return "unknown" and an empty testUrl.

JSON only:
{"kind":"location","location":"<name>","geoId":"<digits|unknown>","testUrl":"<url|>"}`;

  const r = await client.chat.completions.create({
    model: "gpt-5-chat-latest",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [{ role:"system", content: sys }, { role:"user", content: name }]
  });
  const { geoId, testUrl } = JSON.parse(r.choices[0].message.content || "{}");
  if (!geoId || geoId === "unknown") return null;
  const ok = testUrl ? await verifyGeoId(testUrl, geoId, name) : false;
  if (!ok) return null;
  await upsertFacet("location" as any, name, geoId, "llm-verified");
  const key = `${name.toUpperCase().replace(/\s+/g,"_")}_ID`;
  mirrorToJson("locations", key, geoId);
  return geoId;
}

export async function resolveIndustryLLM(input: string): Promise<string|null> {
  const sys = `You resolve LinkedIn industry codes.

Rules:
- Map the requested industry to a LinkedIn numeric industry code (e.g., IT Services → 96).
- If not sure, return "unknown".
- Include a canonicalName field with the normalized industry label you used.

JSON only:
{"kind":"industry","input":"<text>","code":"<digits|unknown>","canonicalName":"<string>"}`;

  const r = await client.chat.completions.create({
    model: "gpt-5-chat-latest",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [{ role:"system", content: sys }, { role:"user", content: input }]
  });
  const { code, canonicalName } = JSON.parse(r.choices[0].message.content || "{}");
  if (!code || code === "unknown") return null;
  if (!verifyIndustryCode(canonicalName || input, code)) return null; // ensure from allowlist
  await upsertFacet("industry" as any, canonicalName || input, code, "llm-verified");
  const key = `${(canonicalName || input).toUpperCase().replace(/\s+/g,"_")}_ID`;
  mirrorToJson("industries", key, code);
  return code;
}

export async function resolveCompanyLLM(name: string): Promise<string|null> {
  const sys = `You resolve LinkedIn company numeric IDs.

Rules:
- Return the numeric company ID if known.
- Include ONE verification URL that a server can GET to validate, ideally a Jobs search with f_C:
  https://www.linkedin.com/jobs/search/?f_C=<ID>&keywords=SAP
- If not sure, return "unknown" and empty testUrl.

JSON only:
{"kind":"company","name":"<company>","companyId":"<digits|unknown>","testUrl":"<url|>"}`;

  const r = await client.chat.completions.create({
    model: "gpt-5-chat-latest",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [{ role:"system", content: sys }, { role:"user", content: name }]
  });
  const { companyId, testUrl } = JSON.parse(r.choices[0].message.content || "{}");
  if (!companyId || companyId === "unknown") return null;
  const ok = testUrl ? await verifyCompanyId(testUrl, companyId, name) : false;
  if (!ok) return null;
  await upsertFacet("company" as any, name, companyId, "llm-verified");
  const key = `${name.toUpperCase().replace(/\s+/g,"_")}_ID`;
  mirrorToJson("companies", key, companyId);
  return companyId;
}
