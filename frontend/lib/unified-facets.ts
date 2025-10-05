/**
 * Unified LinkedIn Facets Manager
 * Provides consistent access to LinkedIn facet data using the unified data manager
 */

import { unifiedData } from './unified-data';

export interface FacetData {
  kind: 'location' | 'industry' | 'company' | 'member';
  code: string;
  name: string;
}

export class UnifiedFacetsManager {
  private static instance: UnifiedFacetsManager;

  private constructor() {}

  public static getInstance(): UnifiedFacetsManager {
    if (!UnifiedFacetsManager.instance) {
      UnifiedFacetsManager.instance = new UnifiedFacetsManager();
    }
    return UnifiedFacetsManager.instance;
  }

  /**
   * Lookup a facet by name and kind
   */
  async lookupFacet(kind: FacetData['kind'], name: string): Promise<string | null> {
    try {
      // First try exact match
      const exactKey = `${name.toUpperCase().replace(/\s+/g, '_')}_ID`;
      let facet = await unifiedData.get<FacetData>('linkedin_facets', exactKey, ['json', 'llm']);
      
      if (facet) {
        return facet.code;
      }

      // Try alias matching
      const allFacets = await unifiedData.getAll<FacetData>('linkedin_facets');
      const normalizedName = name.toLowerCase();
      
      for (const facetData of allFacets) {
        if (facetData.kind === kind) {
          const facetName = facetData.name.toLowerCase();
          if (facetName === normalizedName || 
              facetName.includes(normalizedName) || 
              normalizedName.includes(facetName)) {
            return facetData.code;
          }
        }
      }

      return null;
    } catch (error) {
      console.warn(`Facet lookup failed for ${kind}:${name}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Lookup a facet by exact key (for placeholder resolution)
   */
  async lookupFacetByKey(key: string): Promise<string | null> {
    console.log(`[UNIFIED_FACETS] Looking up key: ${key}`);
    
    try {
      // Try direct key lookup in unified_data
      console.log(`[UNIFIED_FACETS] Step 1: Trying unified_data lookup for ${key}`);
      const facet = await unifiedData.get<FacetData>('linkedin_facets', key, ['json', 'db']);
      
      if (facet) {
        console.log(`[UNIFIED_FACETS] ✅ Found in unified_data: ${facet.code} (source: ${facet.source || 'unknown'})`);
        return facet.code;
      } else {
        console.log(`[UNIFIED_FACETS] ❌ Not found in unified_data`);
      }

      // Fallback to direct JSON import
      console.log(`[UNIFIED_FACETS] Step 2: Trying JSON import fallback for ${key}`);
      try {
        const mapping = await import('../../data/linkedin_facet_mapping.json');
        
        // Check all categories for the key
        const categories = ['locations', 'industries', 'companies', 'members'];
        for (const category of categories) {
          if (mapping.default[category] && mapping.default[category][key]) {
            console.log(`[UNIFIED_FACETS] ✅ Found in JSON (${category}): ${mapping.default[category][key]}`);
            return mapping.default[category][key];
          }
        }
        console.log(`[UNIFIED_FACETS] ❌ Not found in JSON mapping`);
      } catch (jsonError) {
        console.warn(`[UNIFIED_FACETS] JSON import failed for ${key}:`, (jsonError as Error)?.message);
      }

      console.log(`[UNIFIED_FACETS] ❌ All lookups failed for ${key}`);
      return null;
    } catch (error) {
      console.warn(`[UNIFIED_FACETS] Facet lookup by key failed for ${key}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Get all facets of a specific kind
   */
  async getFacetsByKind(kind: FacetData['kind']): Promise<FacetData[]> {
    try {
      const allFacets = await unifiedData.getAll<FacetData>('linkedin_facets');
      return allFacets.filter(facet => facet.kind === kind);
    } catch (error) {
      console.warn(`Get facets by kind failed for ${kind}:`, (error as Error)?.message);
      return [];
    }
  }

  /**
   * Add a new facet
   */
  async addFacet(kind: FacetData['kind'], code: string, name: string, source: string = 'manual'): Promise<void> {
    const key = `${name.toUpperCase().replace(/\s+/g, '_')}_ID`;
    const facetData: FacetData = { kind, code, name };
    
    await unifiedData.save('linkedin_facets', key, facetData, source);
  }

  /**
   * Get facet by code
   */
  async getFacetByCode(code: string): Promise<FacetData | null> {
    try {
      const allFacets = await unifiedData.getAll<FacetData>('linkedin_facets');
      return allFacets.find(facet => facet.code === code) || null;
    } catch (error) {
      console.warn(`Get facet by code failed for ${code}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Get all location facets
   */
  async getLocations(): Promise<FacetData[]> {
    return this.getFacetsByKind('location');
  }

  /**
   * Get all industry facets
   */
  async getIndustries(): Promise<FacetData[]> {
    return this.getFacetsByKind('industry');
  }

  /**
   * Get all company facets
   */
  async getCompanies(): Promise<FacetData[]> {
    return this.getFacetsByKind('company');
  }

  /**
   * Get all member facets
   */
  async getMembers(): Promise<FacetData[]> {
    return this.getFacetsByKind('member');
  }

  /**
   * Resolve a location name to code
   */
  async resolveLocation(locationName: string): Promise<string | null> {
    return this.lookupFacet('location', locationName);
  }

  /**
   * Resolve an industry name to code
   */
  async resolveIndustry(industryName: string): Promise<string | null> {
    return this.lookupFacet('industry', industryName);
  }

  /**
   * Resolve a company name to code
   */
  async resolveCompany(companyName: string): Promise<string | null> {
    return this.lookupFacet('company', companyName);
  }

  /**
   * Replace placeholders in a URL
   */
  async replacePlaceholders(url: string): Promise<{ url: string; missing: string[] }> {
    console.log(`[UNIFIED_FACETS] Starting placeholder replacement for URL: ${url}`);
    let resultUrl = url;
    const missing: string[] = [];
    
    // Find all placeholders in the URL
    const placeholderRegex = /<([A-Z0-9_]+)>/g;
    const matches = [...url.matchAll(placeholderRegex)];
    console.log(`[UNIFIED_FACETS] Found ${matches.length} placeholders: ${matches.map(m => m[1]).join(', ')}`);
    
    for (const match of matches) {
      const placeholder = match[1];
      console.log(`[UNIFIED_FACETS] Processing placeholder: ${placeholder}`);
      
      // Determine the kind
      let kind: FacetData['kind'] = 'location';
      if (/INDUSTRY|SERVICES|SOFTWARE|CONSULT/i.test(placeholder)) kind = 'industry';
      else if (/COMPANY/i.test(placeholder)) kind = 'company';
      else if (/MEMBER/i.test(placeholder)) kind = 'member';
      
      const term = placeholder.replace(/_ID$/, "").replace(/_/g, " ").trim();
      console.log(`[UNIFIED_FACETS] Placeholder ${placeholder} -> kind: ${kind}, term: ${term}`);
      
      // Try to resolve the facet using the placeholder as the key
      const code = await this.lookupFacetByKey(placeholder);
      
      if (code) {
        console.log(`[UNIFIED_FACETS] ✅ Resolved ${placeholder} -> ${code}`);
        // Replace the placeholder with the code
        resultUrl = resultUrl.replace(`<${placeholder}>`, code);
      } else {
        console.log(`[UNIFIED_FACETS] ❌ Failed to resolve ${placeholder}`);
        missing.push(placeholder);
      }
    }
    
    console.log(`[UNIFIED_FACETS] Final URL: ${resultUrl}`);
    console.log(`[UNIFIED_FACETS] Missing: ${missing.length > 0 ? missing.join(', ') : 'none'}`);
    return { url: resultUrl, missing };
  }
}

// Export singleton instance
export const unifiedFacets = UnifiedFacetsManager.getInstance();
