import mapping from "../../data/linkedin_facet_mapping.json";
import { lookupFacet } from "./facet_store";

function classifyPlaceholder(key: string): { kind: "location"|"industry"|"company"|"member"; name: string } | null {
  const name = key.replace(/_ID$/, "").replace(/_/g, " ").trim();
  if (/INDUSTRY|SERVICES|SOFTWARE|CONSULT/i.test(key)) return { kind: "industry", name };
  if (/COMPANY/i.test(key)) return { kind: "company", name };
  if (/MEMBER/i.test(key)) return { kind: "member", name };
  if (key.endsWith("_ID")) return { kind: "location", name };
  return null;
}

export async function replacePlaceholders(url: string) {
  let finalUrl = url;
  const missing = new Set<string>();

  // Step 1: Try JSON mapping first
  const dict: Record<string, string> = {};
  for (const [k, v] of Object.entries(mapping.locations)) dict[k] = v as string;
  for (const [k, v] of Object.entries(mapping.industries)) dict[k] = v as string;
  if ((mapping as any).companies) for (const [k, v] of Object.entries((mapping as any).companies)) dict[k] = v as string;
  if ((mapping as any).members) for (const [k, v] of Object.entries((mapping as any).members)) dict[k] = v as string;

  console.log("replacePlaceholders input:", url);
  console.log("available mappings:", Object.keys(dict));

  // Step 2: Try DB lookup for missing placeholders
  const dbLookups: Promise<void>[] = [];
  
  finalUrl = finalUrl.replace(/<([A-Z0-9_]+)>/g, (m, key) => {
    if (dict[key]) return dict[key];
    
    // Try DB lookup
    const classification = classifyPlaceholder(key);
    if (classification) {
      const lookupPromise = lookupFacet(classification.kind, classification.name).then(code => {
        if (code) {
          dict[key] = code;
        } else {
          missing.add(key);
        }
      });
      dbLookups.push(lookupPromise);
    } else {
      missing.add(key);
    }
    
    return m;
  });

  // Wait for all DB lookups to complete
  await Promise.all(dbLookups);

  // Step 3: Re-run replacement with DB results
  finalUrl = finalUrl.replace(/<([A-Z0-9_]+)>/g, (m, key) => {
    if (dict[key]) {
      console.log(`Replaced ${key} with ${dict[key]}`);
      return dict[key];
    }
    console.log(`Missing placeholder: ${key}`);
    missing.add(key);
    return m;
  });

  console.log("replacePlaceholders output:", finalUrl);
  console.log("missing placeholders:", Array.from(missing));
  return { url: finalUrl, missing: Array.from(missing) };
}


