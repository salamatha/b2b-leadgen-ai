// lib/verify.ts
export async function verifyGeoId(testUrl: string, code: string, name: string): Promise<boolean> {
  try {
    const res = await fetch(testUrl, { redirect: "follow" });
    const final = res.url || testUrl;
    
    // First check: URL should contain the geoId
    if (!final.includes(`geoId=${code}`)) return false;
    
    // Second check: Page content should mention the location name
    const html = await res.text();
    const head = html.slice(0, 12000).toLowerCase();
    const locationName = name.toLowerCase();
    
    // More strict verification - require location name to appear
    if (!head.includes(locationName)) {
      console.warn(`GeoId verification failed: ${code} for "${name}" - location name not found in page`);
      return false;
    }
    
    console.log(`GeoId verification passed: ${code} for "${name}"`);
    return true;
  } catch (error) {
    console.warn(`GeoId verification error for ${code}:`, error);
    return false;
  }
}

const INDUSTRY_ALLOWLIST: Record<string, { code: string; aliases: string[] }> = {
  IT_SERVICES: { code: "96", aliases: ["it services", "information technology & services", "information technology and services"] },
  COMPUTER_SOFTWARE: { code: "4", aliases: ["computer software", "software"] },
  CONSULTING: { code: "73", aliases: ["consulting", "management consulting"] },
  FINANCIAL_SERVICES: { code: "43", aliases: ["financial services"] },
  EDUCATION: { code: "69", aliases: ["education"] },
  STAFFING: { code: "85", aliases: ["staffing", "recruiting"] },
  // add more as needed
};

export function verifyIndustryCode(input: string, code: string): boolean {
  const s = input.trim().toLowerCase();
  return Object.values(INDUSTRY_ALLOWLIST).some(
    v => v.code === code && v.aliases.some(a => s.includes(a))
  );
}

export async function verifyCompanyId(testUrl: string, id: string, companyName: string): Promise<boolean> {
  try {
    const res = await fetch(testUrl, { redirect: "follow" });
    const final = res.url || testUrl;
    // Heuristic: if f_C is preserved and page mentions company in head/title
    const html = await res.text();
    const head = html.slice(0, 20000).toLowerCase();
    const name = companyName.toLowerCase();
    const fCok = final.includes(`f_C=${id}`) || head.includes(`f_C=${id}`);
    const nameOk = head.includes(name);
    return fCok || nameOk;
  } catch { return false; }
}
