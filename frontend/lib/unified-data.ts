/**
 * Unified Data Manager
 * Provides consistent data access patterns across all data types
 */

import { database } from './database';

export interface DataRecord {
  [key: string]: any;
}

export interface DataSource {
  json?: string;
  llm?: string;
  api?: string;
}

export class UnifiedDataManager {
  private static instance: UnifiedDataManager;
  private cache = new Map<string, any>();

  private constructor() {}

  public static getInstance(): UnifiedDataManager {
    if (!UnifiedDataManager.instance) {
      UnifiedDataManager.instance = new UnifiedDataManager();
    }
    return UnifiedDataManager.instance;
  }

  /**
   * Get data with fallback strategy: Database -> JSON -> LLM -> API
   */
  async get<T = DataRecord>(
    table: string,
    key: string,
    fallbackSources: ('json' | 'llm' | 'api')[] = ['json', 'llm']
  ): Promise<T | null> {
    // 1. Try cache first
    const cacheKey = `${table}:${key}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey) as T;
    }

    // 2. Try database
    let result = await this.getFromDatabase<T>(table, key);
    if (result) {
      this.cache.set(cacheKey, result);
      return result;
    }

    // 3. Try fallback sources
    for (const source of fallbackSources) {
      result = await this.getFromFallback<T>(table, key, source);
      if (result) {
        // Save to database for next time
        await this.saveToDatabase(table, key, result, source);
        this.cache.set(cacheKey, result);
        return result;
      }
    }

    return null;
  }

  /**
   * Save data to database
   */
  async save<T = DataRecord>(
    table: string,
    key: string,
    data: T,
    source: string = 'manual'
  ): Promise<void> {
    await this.saveToDatabase(table, key, data, source);
    
    // Update cache
    const cacheKey = `${table}:${key}`;
    this.cache.set(cacheKey, data);
  }

  /**
   * Get data from database
   */
  private async getFromDatabase<T>(table: string, key: string): Promise<T | null> {
    console.log(`[UNIFIED_DATA] Database lookup: ${table}:${key}`);
    try {
      // For LinkedIn facets, try LinkedInFacet table first
      if (table === 'linkedin_facets' && key.endsWith('_ID')) {
        const kind = this.getKindFromKey(key);
        const name = this.getNameFromKey(key);
        
        if (kind && name) {
          console.log(`[UNIFIED_DATA] Trying LinkedInFacet table for ${name} (${kind})`);
          const facetResult = await database.query(
            'SELECT code, name, kind FROM "LinkedInFacet" WHERE kind = $1 AND LOWER(name) = LOWER($2)',
            [kind, name]
          );
          
          if (facetResult && facetResult.rows && facetResult.rows.length > 0) {
            const facet = facetResult.rows[0];
            const data = { code: facet.code, name: facet.name, kind: facet.kind };
            console.log(`[UNIFIED_DATA] ✅ Found in LinkedInFacet: ${JSON.stringify(data)}`);
            return data as T;
          }
          
          // Try alias table
          const aliasResult = await database.query(`
            SELECT f.code, f.name, f.kind 
            FROM "LinkedInFacetAlias" fa 
            JOIN "LinkedInFacet" f ON fa."facetId" = f.id 
            WHERE fa.normalized = $1 AND f.kind = $2
          `, [name.toLowerCase(), kind]);
          
          if (aliasResult && aliasResult.rows && aliasResult.rows.length > 0) {
            const facet = aliasResult.rows[0];
            const data = { code: facet.code, name: facet.name, kind: facet.kind };
            console.log(`[UNIFIED_DATA] ✅ Found in LinkedInFacetAlias: ${JSON.stringify(data)}`);
            return data as T;
          }
        }
      }
      
      // Fallback to unified_data table
      const result = await database.query(
        'SELECT data FROM unified_data WHERE table_name = $1 AND record_key = $2',
        [table, key]
      );
      
      console.log(`[UNIFIED_DATA] Database query result: ${result ? result.rows?.length || 0 : 0} rows`);
      
      if (result && result.rows && result.rows.length > 0) {
        console.log(`[UNIFIED_DATA] ✅ Found in unified_data: ${JSON.stringify(result.rows[0].data)}`);
        return result.rows[0].data as T;
      }
      
      console.log(`[UNIFIED_DATA] ❌ Not found in database`);
      return null;
    } catch (error) {
      console.warn(`[UNIFIED_DATA] Database lookup failed for ${table}:${key}:`, (error as Error)?.message);
      return null;
    }
  }
  
  private getKindFromKey(key: string): string | null {
    if (/INDUSTRY|SERVICES|SOFTWARE|CONSULT/i.test(key)) return 'industry';
    if (/COMPANY/i.test(key)) return 'company';
    if (/MEMBER/i.test(key)) return 'member';
    if (/ID$/i.test(key)) return 'location';
    return null;
  }
  
  private getNameFromKey(key: string): string | null {
    const name = key.replace(/_ID$/, '').replace(/_/g, ' ');
    const nameMap: Record<string, string> = {
      'SAUDI ARABIA': 'Saudi Arabia',
      'UNITED STATES': 'United States',
      'UNITED KINGDOM': 'United Kingdom',
      'UNITED ARAB EMIRATES': 'United Arab Emirates'
    };
    return nameMap[name] || name;
  }

  /**
   * Save data to database
   */
  private async saveToDatabase<T>(
    table: string,
    key: string,
    data: T,
    source: string
  ): Promise<void> {
    try {
      await database.query(
        `INSERT INTO unified_data (table_name, record_key, data, source)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (table_name, record_key)
         DO UPDATE SET data = $3, source = $4, updated_at = NOW()`,
        [table, key, JSON.stringify(data), source]
      );
    } catch (error) {
      console.warn(`Database save failed for ${table}:${key}:`, (error as Error)?.message);
    }
  }

  /**
   * Get data from fallback sources (JSON, LLM, API)
   */
  private async getFromFallback<T>(
    table: string,
    key: string,
    source: 'json' | 'llm' | 'api'
  ): Promise<T | null> {
    try {
      switch (source) {
        case 'json':
          return await this.getFromJson<T>(table, key);
        case 'llm':
          return await this.getFromLLM<T>(table, key);
        case 'api':
          return await this.getFromAPI<T>(table, key);
        default:
          return null;
      }
    } catch (error) {
      console.warn(`Fallback ${source} failed for ${table}:${key}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Get data from JSON file
   */
  private async getFromJson<T>(table: string, key: string): Promise<T | null> {
    try {
      // Map table names to JSON files
      const jsonFiles: Record<string, string> = {
        linkedin_facets: '../../../data/linkedin_facet_mapping.json',
        users: '../../../data/users.json',
        leads: '../../../data/leads.json'
      };

      const jsonFile = jsonFiles[table];
      if (!jsonFile) return null;

      // Try to read JSON file directly
      const fs = await import('fs');
      const path = await import('path');
      
      const jsonPath = path.resolve(jsonFile);
      const jsonContent = fs.readFileSync(jsonPath, 'utf8');
      const data = JSON.parse(jsonContent);

      // Extract the specific key from JSON structure
      if (table === 'linkedin_facets') {
        const locations = data.locations || {};
        const industries = data.industries || {};
        const companies = data.companies || {};
        const members = data.members || {};
        
        const allFacets = { ...locations, ...industries, ...companies, ...members };
        return allFacets[key] ? { code: allFacets[key], name: key } : null;
      }

      return data[key] || null;
    } catch (error) {
      console.warn(`JSON lookup failed for ${table}:${key}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Get data from LLM resolution
   */
  private async getFromLLM<T>(table: string, key: string): Promise<T | null> {
    try {
      // Only support LLM resolution for LinkedIn facets
      if (table !== 'linkedin_facets') return null;

      // Import LLM resolvers
      const { resolveLocationLLM, resolveIndustryLLM, resolveCompanyLLM } = await import('./llm_resolve');
      
      // Determine the kind of facet
      let kind: 'location' | 'industry' | 'company' | 'member' = 'location';
      if (/INDUSTRY|SERVICES|SOFTWARE|CONSULT/i.test(key)) kind = 'industry';
      else if (/COMPANY/i.test(key)) kind = 'company';
      else if (/MEMBER/i.test(key)) kind = 'member';

      const term = key.replace(/_ID$/, "").replace(/_/g, " ").trim();
      let code: string | null = null;
      
      if (kind === "location") code = await resolveLocationLLM(term);
      else if (kind === "industry") code = await resolveIndustryLLM(term);
      else if (kind === "company") code = await resolveCompanyLLM(term);
      
      if (code) {
        return { code, name: term, kind } as T;
      }
      
      return null;
    } catch (error) {
      console.warn(`LLM resolution failed for ${table}:${key}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Get data from API
   */
  private async getFromAPI<T>(table: string, key: string): Promise<T | null> {
    try {
      // Placeholder for API-based data retrieval
      // This would be implemented for specific tables that need API calls
      console.log(`API lookup not implemented for ${table}:${key}`);
      return null;
    } catch (error) {
      console.warn(`API lookup failed for ${table}:${key}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Get all records for a table
   */
  async getAll<T = DataRecord>(table: string): Promise<T[]> {
    try {
      const result = await database.query(
        'SELECT data FROM unified_data WHERE table_name = $1 ORDER BY created_at DESC',
        [table]
      );
      
      return (result || []).map(row => row.data as T);
    } catch (error) {
      console.warn(`Database getAll failed for ${table}:`, (error as Error)?.message);
      return [];
    }
  }

  /**
   * Delete a record
   */
  async delete(table: string, key: string): Promise<void> {
    try {
      await database.query(
        'DELETE FROM unified_data WHERE table_name = $1 AND record_key = $2',
        [table, key]
      );
      
      // Remove from cache
      const cacheKey = `${table}:${key}`;
      this.cache.delete(cacheKey);
    } catch (error) {
      console.warn(`Database delete failed for ${table}:${key}:`, (error as Error)?.message);
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Close database connection
   */
  async close(): Promise<void> {
    await database.close();
  }
}

// Export singleton instance
export const unifiedData = UnifiedDataManager.getInstance();
