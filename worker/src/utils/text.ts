export function contains(hay?: string | null, needle?: string | null) {
  return (hay ?? "").toLowerCase().includes((needle ?? "").toLowerCase());
}
