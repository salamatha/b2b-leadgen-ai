export const COUNTRY_NAMES = [
  "australia","india","united states","united kingdom","england","uk",
  "germany","singapore","uae","united arab emirates","saudi","saudi arabia",
  "qatar","new zealand","nz","canada","france","spain","italy","netherlands",
  "japan","china","south korea","brazil","mexico","argentina","chile",
  "south africa","egypt","turkey","russia","poland","sweden","norway",
  "denmark","finland","belgium","austria","switzerland","portugal",
  "greece","ireland","scotland","wales","northern ireland"
  // add more as needed
];

export function isLocationWord(s: string): boolean {
  const t = s.trim().toLowerCase();
  return COUNTRY_NAMES.some(name => t === name || t.includes(name));
}
