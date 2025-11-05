const STOP = new Set([
  "and","or","also","in","search","the","a","an","to","with","for","by","on","of",
  "company","companies","related","around","size","people","employees","within","industry",
  "sized","between","about","near","close","nearby","around","approximately","roughly",
  "services","service","solutions","solution","business","firms","firm","organizations","organization"
]);

const LOCATION_WORDS = [
  "australia","india","united states","usa","united kingdom","uk","england","germany","singapore",
  "uae","united arab emirates","saudi","saudi arabia","qatar","new zealand","nz","canada","france",
  "spain","italy","netherlands","gulf","europe","apac","emea","americas"
];

const TECH_KEYWORDS = new Set([
  "sap","oracle","microsoft","ibm","aws","azure","java","python","javascript","react","angular",
  "node","docker","kubernetes","api","cloud","saas","paas","iaas","ai","ml","data","analytics",
  "erp","crm","hr","finance","marketing","sales","support","consulting","development","software",
  "technology","tech","it","information","systems","platform","liferay","salesforce","workday"
]);

function isLocationTerm(s: string) {
  const t = s.trim().toLowerCase();
  return LOCATION_WORDS.some(n => t === n || t.includes(n));
}

function isTechKeyword(s: string) {
  const t = s.trim().toLowerCase();
  return TECH_KEYWORDS.has(t) || /^[A-Z]{2,}$/.test(s); // All caps 2+ chars (like SAP, ERP)
}

/** merge current keywords with any new terms from the user's message */
export function mergeKeywords(prev: string[] = [], userText: string): string[] {
  // quoted terms get highest priority
  const quoted = [...userText.matchAll(/"([^"]+)"/g)].map(m => m[1].trim()).filter(Boolean);

  // loose tokens (keep only tech/product-like terms)
  const loose = (userText.match(/\b([A-Za-z0-9+._-]{3,})\b/g) || [])
    .filter(w => {
      const lower = w.toLowerCase();
      // Must pass ALL filters: not stop word, not location, AND must be tech keyword or acronym
      return !STOP.has(lower) && 
             !isLocationTerm(w) && 
             (isTechKeyword(w) || /^[A-Z]{2,}$/.test(w));
    });

  const adds = [...quoted, ...loose];

  console.log("Keyword hygiene debug - quoted:", quoted);
  console.log("Keyword hygiene debug - loose tokens:", loose);
  console.log("Keyword hygiene debug - adds:", adds);

  const out: string[] = [];
  const seen = new Set<string>();
  for (const k of [...prev, ...adds]) {
    const key = k.toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(k); }
  }
  return out.slice(0, 8); // keep tidy
}
