import mapping from "../../data/linkedin_facet_mapping.json";
import { lookupFacet } from "./facet_store";
import { unifiedFacets } from "./unified-facets";

function classifyPlaceholder(key: string): { kind: "location"|"industry"|"company"|"member"; name: string } | null {
  const name = key.replace(/_ID$/, "").replace(/_/g, " ").trim();
  if (/INDUSTRY|SERVICES|SOFTWARE|CONSULT/i.test(key)) return { kind: "industry", name };
  if (/COMPANY/i.test(key)) return { kind: "company", name };
  if (/MEMBER/i.test(key)) return { kind: "member", name };
  if (key.endsWith("_ID")) return { kind: "location", name };
  return null;
}

export async function replacePlaceholders(url: string) {
  console.log("replacePlaceholders input:", url);
  
  // Use unified facets manager for better consistency
  try {
    console.log("[FACETS] Trying unified facets manager...");
    const result = await unifiedFacets.replacePlaceholders(url);
    console.log("replacePlaceholders output (unified):", result.url);
    console.log("[FACETS] Unified facets manager succeeded");
    return result;
  } catch (error) {
    console.warn("Unified facets failed, falling back to legacy method:", (error as Error)?.message);
    console.log("[FACETS] Unified facets failed, using legacy method");
    
    // Fallback to legacy method
    let finalUrl = url;
    const missing = new Set<string>();

    // Step 1: Try JSON mapping first
    const dict: Record<string, string> = {};
    for (const [k, v] of Object.entries(mapping.locations)) dict[k] = v as string;
    for (const [k, v] of Object.entries(mapping.industries)) dict[k] = v as string;
    if ((mapping as any).companies) for (const [k, v] of Object.entries((mapping as any).companies)) dict[k] = v as string;
    if ((mapping as any).members) for (const [k, v] of Object.entries((mapping as any).members)) dict[k] = v as string;

    console.log("[FACETS] available mappings:", Object.keys(dict));
    console.log("[FACETS] France in JSON mapping:", dict.FRANCE_ID || "NOT FOUND");

    // Step 2: Try DB lookup for missing placeholders
    const dbLookups: Promise<void>[] = [];
    
    finalUrl = finalUrl.replace(/<([A-Z0-9_]+)>/g, (m, key) => {
      console.log(`[FACETS] Processing placeholder: ${key}`);
      if (dict[key]) {
        console.log(`[FACETS] ✅ Found in JSON: ${key} -> ${dict[key]}`);
        return dict[key];
      }
      
      // Try DB lookup
      const classification = classifyPlaceholder(key);
      console.log(`[FACETS] ${key} not in JSON, classification:`, classification);
      if (classification) {
        const lookupPromise = lookupFacet(classification.kind, classification.name).then(code => {
          if (code) {
            console.log(`[FACETS] ✅ Found in DB: ${key} -> ${code}`);
            dict[key] = code;
          } else {
            console.log(`[FACETS] ❌ Not found in DB: ${key}`);
            missing.add(key);
          }
        });
        dbLookups.push(lookupPromise);
      } else {
        console.log(`[FACETS] ❌ Could not classify: ${key}`);
        missing.add(key);
      }
      
      return m;
    });

    // Wait for all DB lookups to complete
    await Promise.all(dbLookups);

    // Step 3: Re-run replacement with DB results
    finalUrl = finalUrl.replace(/<([A-Z0-9_]+)>/g, (m, key) => {
      if (dict[key]) {
        console.log(`[FACETS] ✅ Final replacement: ${key} -> ${dict[key]} (source: ${key === 'FRANCE_ID' ? 'DB' : 'JSON/DB'})`);
        return dict[key];
      }
      console.log(`[FACETS] ❌ Final missing placeholder: ${key}`);
      missing.add(key);
      return m;
    });

    console.log("replacePlaceholders output (legacy):", finalUrl);
    console.log("missing placeholders:", Array.from(missing));
    return { url: finalUrl, missing: Array.from(missing) };
  }
}


