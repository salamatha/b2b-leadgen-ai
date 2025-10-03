export function extractAddedTerms(instruction: string): string[] {
  const quoted = [...instruction.matchAll(/"([^"]+)"/g)].map(m => m[1].trim()).filter(Boolean);
  if (quoted.length) return quoted;
  const inc = instruction.match(/\b(?:include|add|also add|with|plus)\s+([A-Za-z0-9.+_\/-]+)/i);
  return inc ? [inc[1].trim()] : [];
}

export function extractAdds(instruction: string): string[] {
  const quoted = [...instruction.matchAll(/"([^"]+)"/g)].map(m => m[1].trim()).filter(Boolean);
  if (quoted.length) return quoted;
  
  // Match "add/include [term]" patterns
  const addMatches = [...instruction.matchAll(/\b(?:include|add|also add|with|plus)\s+([A-Za-z0-9.+_\/\s-]+)/gi)];
  const adds = addMatches.map(m => m[1].trim()).filter(Boolean);
  
  return adds;
}

export function extractRemoves(instruction: string): string[] {
  const removeMatches = [...instruction.matchAll(/\b(?:remove|exclude|without|minus|drop)\s+([A-Za-z0-9.+_\/\s-]+)/gi)];
  return removeMatches.map(m => m[1].trim()).filter(Boolean);
}

export function mergeKeywords(existing: string[], toAdd: string[]): string[] {
  const out = [...existing];
  const seen = new Set(existing.map(x => x.toLowerCase()));
  for (const t of toAdd) {
    if (!t) continue;
    const low = t.toLowerCase();
    if (!seen.has(low)) { out.push(t); seen.add(low); }
  }
  return out;
}


