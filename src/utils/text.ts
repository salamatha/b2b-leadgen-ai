// src/utils/text.ts
export function contains(hay?: string | null, needle?: string | null): boolean {
  return (hay ?? "").toLowerCase().includes((needle ?? "").toLowerCase());
}
