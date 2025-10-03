/**
 * Minimal Validator - Touch Only When Needed
 *
 * Contract: Only edits when necessary; otherwise returns the original URL.
 *
 * Inputs:
 * - user_text: Raw user input
 * - candidate_url: GPT-generated URL (optional, can be null)
 * - normalized: Normalized JSON from preprocessing
 * - root: Detected search type (if available)
 *
 * Outputs:
 * - final_url: The validated/processed URL
 * - action: 'unchanged' | 'soft_fixed' | 'rebuilt'
 * - issues: Array of validation issues found
 *
 * Three Hard Rules (force rebuild):
 * 1. Root match: URL path must match user intent
 * 2. Keyword integrity: Salient tokens must be preserved
 * 3. Needs-code mapping: Required facets must have valid codes
 *
 * Three Outcomes:
 * - unchanged: URL already valid; return as-is
 * - soft_fixed: Small fixes (strip unknown params, map labels→codes)
 * - rebuilt: Rebuild minimal URL from normalized + templates
 */

import prisma from "../db/prisma.ts";

export interface ValidatorInput {
  user_text: string;
  candidate_url?: string | null;
  normalized: {
    company_name?: string | null;
    country?: string | null;
    industry?: string | null;
    company_size?: number | null;
    root?: 'companies' | 'people' | 'jobs' | 'posts';
    salient_tokens?: string[];
  };
  root?: 'companies' | 'people' | 'jobs' | 'posts';
}

export interface ValidatorOutput {
  final_url: string;
  action: 'unchanged' | 'soft_fixed' | 'rebuilt';
  issues: string[];
  root_decision: 'companies' | 'people' | 'jobs' | 'posts';
}

export class MinimalValidator {
  // Config (always enabled by default)
  private static readonly CONFIG = {
    enabled: process.env.MIN_VALIDATOR_ENABLED === 'true' || true,
    strictRootFix: process.env.STRICT_ROOT_FIX === 'true' || true,
    strictKeywordIntegrity: process.env.STRICT_KEYWORD_INTEGRITY === 'true' || true
  };

  // Sensitive acronyms that must be preserved
  private static readonly SENSITIVE_ACRONYMS = new Set([
    'SAP','IBM','AWS','TCS','WIPRO','INFOSYS','ACCENTURE','DELOITTE','PWC','KPMG',
    'GOOGLE','MICROSOFT','APPLE','AMAZON','META','NETFLIX','TESLA','ORACLE','SALESFORCE',
    'ADOBE','INTEL','CISCO','VMWARE','REDHAT','DOCKER','KUBERNETES','REACT','ANGULAR',
    'VUE','NODE','PYTHON','JAVA','JAVASCRIPT','TYPESCRIPT','PHP','RUBY','GO','RUST'
  ]);

  // Stopwords for salient token extraction
  private static readonly STOPWORDS = new Set([
    'the','a','an','and','or','but','in','on','at','to','for','of','with','by',
    'is','are','was','were','be','been','being','have','has','had','do','does','did',
    'will','would','could','should','may','might','must','can','this','that','these',
    'those','i','you','he','she','it','we','they','me','him','her','us','them',
    'my','your','his','her','its','our','their','mine','yours','hers','ours','theirs'
  ]);

  /**
   * Main validation entry point
   */
  static async validate(input: ValidatorInput): Promise<ValidatorOutput> {
    console.log("[MIN_VALIDATOR] ===== VALIDATOR CALLED =====");
    console.log("[MIN_VALIDATOR] Config:", this.CONFIG);
    console.log("[MIN_VALIDATOR] Input:", input);

    if (!this.CONFIG.enabled) {
      return {
        final_url: input.candidate_url || this.buildFallbackUrl(input.normalized),
        action: 'unchanged',
        issues: [],
        root_decision: input.root || 'companies'
      };
    }

    const issues: string[] = [];

    // Step 1: Root
    const rootDecision = input.normalized?.root || input.root || this.classifyRoot(input.user_text);
    console.log("[MIN_VALIDATOR] Root decision:", rootDecision);

    // Step 2: Salient tokens (prefer normalized)
    const salientTokens = (input.normalized?.salient_tokens?.length
      ? input.normalized.salient_tokens
      : this.extractSalientTokens(input.user_text)) || [];
    console.log("[MIN_VALIDATOR] Salient tokens:", salientTokens);

    // Step 3: Validate candidate URL (if present)
    if (input.candidate_url) {
      const urlValidation = await this.validateCandidateUrl(
        input.candidate_url,
        rootDecision,
        salientTokens,
        input.normalized
      );
      issues.push(...urlValidation.issues);

      if (!urlValidation.hasHardIssues) {
        // Soft fixes: (1) keywords trim, (2) industry code correction (IT Services -> 96), (3) size fallback if needed
        let finalUrl = input.candidate_url;
        let action: 'unchanged' | 'soft_fixed' = 'unchanged';
        try {
          const urlObj = new URL(input.candidate_url);
          const params = new URLSearchParams(urlObj.search);

          // (1) Keyword trim to salient tokens
          const keywords = params.get('keywords') || '';
          const keywordWords = keywords.trim().split(/\s+/);
          const shouldTrim = (keywordWords.length > 3 || keywords.length > 30) && salientTokens.length >= 1;
          if (shouldTrim) {
            const newKeywords = salientTokens.join(' ');
            params.set('keywords', newKeywords);
            action = 'soft_fixed';
            issues.push(`Keywords trimmed from "${keywords}" to "${newKeywords}"`);
          }

          // (2) Industry code correction: if normalized says IT Services but param is 4, override to 96
          if ((input.normalized?.industry || '').toLowerCase() === 'information technology & services') {
            const indParam = params.get('industryCompanyVertical');
            if (indParam && /"4"/.test(indParam)) {
              params.set('industryCompanyVertical', JSON.stringify(['96']));
              action = 'soft_fixed';
              issues.push('Corrected industryCompanyVertical from "4" to "96" for IT Services');
            }
          }

          // (3) Company size correction: ensure letter A..H; if invalid, recompute from normalized size
          const sizeParam = params.get('companySize');
          if (sizeParam && !/"[A-H]"/.test(sizeParam) && input.normalized?.company_size) {
            const bucket = await this.resolveCompanySize(input.normalized.company_size) || this.getFallbackSizeBucketLetter(input.normalized.company_size);
            if (bucket) {
              params.set('companySize', JSON.stringify([bucket]));
              action = 'soft_fixed';
              issues.push(`Corrected companySize to "${bucket}"`);
            }
          }

          urlObj.search = params.toString();
          finalUrl = urlObj.toString();
        } catch (e) {
          console.warn("[MIN_VALIDATOR] Soft fix failed:", e);
        }

        return {
          final_url: finalUrl,
          action,
          issues,
          root_decision: rootDecision
        };
      }
    }

    // Step 4: Rebuild from normalized
    const rebuiltUrl = await this.rebuildFromNormalized(input.normalized, rootDecision);
    return {
      final_url: rebuiltUrl,
      action: 'rebuilt',
      issues,
      root_decision: rootDecision
    };
  }

  /**
   * Classify search root from user text
   */
  private static classifyRoot(userText: string): 'companies' | 'people' | 'jobs' | 'posts' {
    const t = userText.toLowerCase();
    const companies = ['company','companies','vendor','vendors','partner','partners','provider','providers','supplier','suppliers','organization','organizations'];
    const jobs = ['jobs','hiring','openings','vacancies','positions','careers','employment'];
    const people = ['skills','profiles','candidates','developers','engineers','people','talent','professionals'];
    const posts = ['posts','content','articles','updates','news'];

    const sCompanies = companies.reduce((n,k)=>n+(t.includes(k)?1:0),0);
    const sJobs = jobs.reduce((n,k)=>n+(t.includes(k)?1:0),0);
    const sPeople = people.reduce((n,k)=>n+(t.includes(k)?1:0),0);
    const sPosts = posts.reduce((n,k)=>n+(t.includes(k)?1:0),0);

    if (sCompanies>0) return 'companies';
    const max = Math.max(sJobs,sPeople,sPosts);
    if (max===0) return 'companies';
    return (['jobs','people','posts'] as const)[[sJobs,sPeople,sPosts].indexOf(max)];
  }

  /**
   * Extract salient tokens from user text
   */
  private static extractSalientTokens(userText: string): string[] {
    const words = userText.split(/\s+/);
    const out: string[] = [];
    for (const w of words) {
      const clean = w.replace(/[^\w]/g,'');
      if (!clean || clean.length<2) continue;
      const upper = clean.toUpperCase();
      const lower = clean.toLowerCase();
      if (this.SENSITIVE_ACRONYMS.has(upper)) { out.push(clean); continue; }
      if (this.STOPWORDS.has(lower)) continue;
      if (/^[A-Z]{2,6}$/.test(clean)) { out.push(clean); continue; }
    }
    return out;
  }

  /**
   * Validate candidate URL (hard rules)
   */
  private static async validateCandidateUrl(
    candidateUrl: string,
    rootDecision: string,
    salientTokens: string[],
    normalized: any
  ): Promise<{ hasHardIssues:boolean; issues:string[]; fixed_url?:string; }> {
    const issues: string[] = [];
    let hard = false;

    try {
      const urlObj = new URL(candidateUrl);
      const pathname = urlObj.pathname;
      const params = new URLSearchParams(urlObj.search);

      const expected: Record<string,string> = {
        people: '/search/results/people/',
        jobs: '/jobs/search/',
        companies: '/search/results/companies/',
        posts: '/search/results/content/'
      };
      const want = expected[rootDecision as keyof typeof expected];
      if (!pathname.includes(want)) {
        issues.push(`URL path "${pathname}" does not match expected path for ${rootDecision} search`);
        hard = true;
      }

      // Keyword integrity (hard)
      if (this.CONFIG.strictKeywordIntegrity) {
        const keywords = (params.get('keywords') || '').trim();
        const words = keywords ? keywords.split(/\s+/) : [];
        if (words.length > 5 && salientTokens.length >= 1) {
          issues.push(`Keywords too long (${words.length} words), should be salient tokens only`);
          hard = true;
        }
        for (const token of salientTokens) {
          if (!keywords.toLowerCase().includes(token.toLowerCase())) {
            issues.push(`Salient token "${token}" missing from keywords`);
            hard = true;
          }
        }
      }

      // Param whitelist (soft)
      const allowed = await this.getAllowedParams(rootDecision);
      for (const [p] of params) {
        if (!allowed.includes(p)) {
          issues.push(`Parameter "${p}" not allowed for ${rootDecision} search`);
        }
      }

      // Missing-required-facets (hard) when normalized has strong signals
      if (rootDecision === 'companies') {
        const needsGeo = !!normalized?.country;
        const needsIndustry = !!normalized?.industry;
        const needsSize = !!normalized?.company_size;
        const hasGeo = params.has('companyHqGeo');
        const hasIndustry = params.has('industryCompanyVertical');
        const hasSize = params.has('companySize');
        if ((needsGeo && !hasGeo) || (needsIndustry && !hasIndustry) || (needsSize && !hasSize)) {
          issues.push('Candidate URL missing required mapped facets present in normalized input');
          // This is a deterministic rule: if we have normalized facets, we must render them
          hard = true;
        }
      }
    } catch (e) {
      issues.push(`Invalid URL format: ${e}`);
      hard = true;
    }

    return { hasHardIssues: hard, issues };
  }

  /**
   * Allowed params for a root
   */
  private static async getAllowedParams(root: string): Promise<string[]> {
    try {
      const facetDefs = await prisma.$queryRaw`
        SELECT facet_key 
        FROM app_facet_def 
        WHERE category = ${root} AND is_active = true
      ` as Array<{ facet_key: string }>;
      return facetDefs.map(r => r.facet_key);
    } catch (e) {
      console.error("[MIN_VALIDATOR] getAllowedParams error:", e);
      // sensible defaults
      if (root === 'companies') return ['keywords','companyHqGeo','companySize','industryCompanyVertical','origin','sid'];
      if (root === 'people') return ['keywords','geoUrn','currentCompany','pastCompany','school','industry','title','skills','origin','sid'];
      if (root === 'jobs') return ['keywords','f_TPR','f_E','f_WRA','f_I','origin','sid'];
      return ['keywords','origin','sid'];
    }
  }

  /**
   * Rebuild URL from normalized input (companies canon)
   */
  private static async rebuildFromNormalized(
    normalized: any,
    root: 'companies' | 'people' | 'jobs' | 'posts'
  ): Promise<string> {
    const base: Record<typeof root, string> = {
      companies: 'https://www.linkedin.com/search/results/companies/',
      people: 'https://www.linkedin.com/search/results/people/',
      jobs: 'https://www.linkedin.com/jobs/search/',
      posts: 'https://www.linkedin.com/search/results/content/'
    };
    const params = new URLSearchParams();

    // Keywords from salient tokens > company_name > fallback
    const kw = (normalized.salient_tokens?.length ? normalized.salient_tokens.join(' ')
              : (normalized.company_name || '')) || '';
    if (kw) params.set('keywords', kw);

    // Always append origin & sid
    params.set('origin', 'FACETED_SEARCH');
    params.set('sid', 'kb!');

    if (root === 'companies') {
      // GEO
      if (normalized.country) {
        let code: string | null = null;
        try { code = await this.resolveGeoCode(normalized.country); }
        catch { /* ignore */ }
        if (!code) code = this.getFallbackGeoCode(normalized.country);
        if (code) params.set('companyHqGeo', JSON.stringify([code]));
      }

      // INDUSTRY (code!)
      if (normalized.industry) {
        let code: string | null = null;
        try { code = await this.resolveIndustryCode(normalized.industry); }
        catch { /* ignore */ }
        if (!code) code = this.getFallbackIndustryCode(normalized.industry);
        // Enforce correct IT Services code (96) even if DB returns legacy 4
        if ((normalized.industry || '').toLowerCase() === 'information technology & services' && code === '4') {
          code = '96';
        }
        if (code) params.set('industryCompanyVertical', JSON.stringify([code]));
      }

      // SIZE (bucket letter A..H)
      if (normalized.company_size) {
        let bucket: string | null = null;
        try { bucket = await this.resolveCompanySize(normalized.company_size); }
        catch { /* ignore */ }
        if (!bucket) bucket = this.getFallbackSizeBucketLetter(normalized.company_size);
        if (bucket) params.set('companySize', JSON.stringify([bucket]));
      }
    }

    return `${base[root]}?${params.toString()}`;
  }

  /**
   * Geo: return code (e.g., "101452733" for Australia)
   * Try exact/ILIKE; fallback to alias table; finally null.
   */
  private static async resolveGeoCode(country: string): Promise<string | null> {
    try {
      const res1 = await prisma.$queryRaw`
        SELECT code FROM linkedin_geo 
        WHERE name ILIKE ${'%' + country + '%'}
        ORDER BY (CASE WHEN name ILIKE ${country} THEN 0 ELSE 1 END), name ASC
        LIMIT 1
      ` as Array<{ code: string }>;
      if (res1.length) return res1[0].code;

      const res2 = await prisma.$queryRaw`
        SELECT lg.code 
        FROM linkedin_geo lg
        JOIN linkedin_geo_alias lga ON lga.geo_code = lg.code
        WHERE lga.alias ILIKE ${'%' + country + '%'}
        LIMIT 1
      ` as Array<{ code: string }>;
      if (res2.length) return res2[0].code;

      return null;
    } catch (e) {
      console.error("[MIN_VALIDATOR] resolveGeoCode error:", e);
      return null;
    }
  }

  /**
   * Industry: return code (e.g., "96" for IT & Services)
   */
  private static async resolveIndustryCode(industry: string): Promise<string | null> {
    try {
      const res1 = await prisma.$queryRaw`
        SELECT code FROM linkedin_industry 
        WHERE name ILIKE ${'%' + industry + '%'}
        ORDER BY (CASE WHEN name ILIKE ${industry} THEN 0 ELSE 1 END), name ASC
        LIMIT 1
      ` as Array<{ code: string }>;
      if (res1.length) return String(res1[0].code);
  
      const res2 = await prisma.$queryRaw`
        SELECT li.code 
        FROM linkedin_industry li
        JOIN linkedin_industry_alias lia ON lia.industry_code = li.code
        WHERE lia.alias ILIKE ${'%' + industry + '%'}
        LIMIT 1
      ` as Array<{ code: string }>;
      if (res2.length) return String(res2[0].code);
  
      return null;
    } catch (e) {
      console.error("[MIN_VALIDATOR] resolveIndustryCode error:", e);
      return null;
    }
  }
  
  

  /**
   * Company size: return bucket letter A..H
   * A:1-10, B:11-50, C:51-200, D:201-500, E:501-1,000, F:1,001-5,000, G:5,001-10,000, H:10,001+
   */
  private static async resolveCompanySize(size: number): Promise<string | null> {
    try {
      // Prefer DB bucket if available
      const res = await prisma.$queryRaw`
        SELECT size_bucket 
        FROM linkedin_company_size
        WHERE ${size} BETWEEN min_employees AND max_employees
        LIMIT 1
      ` as Array<{ size_bucket: string }>;
      if (res.length) return res[0].size_bucket;

      return this.getFallbackSizeBucketLetter(size);
    } catch (e) {
      console.error("[MIN_VALIDATOR] resolveCompanySize error:", e);
      return this.getFallbackSizeBucketLetter(size);
    }
  }

  /**
   * Fallback companies URL (with origin/sid) if no candidate
   */
  private static buildFallbackUrl(normalized: any): string {
    const base = 'https://www.linkedin.com/search/results/companies/';
    const params = new URLSearchParams();
    const kw = (normalized.salient_tokens?.length ? normalized.salient_tokens.join(' ')
              : (normalized.company_name || '')) || 'search';
    params.set('keywords', kw);
    params.set('origin', 'FACETED_SEARCH');
    params.set('sid', 'kb!');
    return `${base}?${params.toString()}`;
  }

  /**
   * Fallback geo code mapping
   */
  private static getFallbackGeoCode(country: string): string | null {
    const m: Record<string,string> = {
      'australia':'101452733',
      'united states':'101165590','usa':'101165590',
      'united kingdom':'101165590','uk':'101165590', // NOTE: adjust if you store UK separately
      'canada':'101174742',
      'germany':'101282230',
      'france':'105015875',
      'india':'102713980',
      'singapore':'102454443',
      'japan':'101355337',
      'china':'105117694'
    };
    return m[country.toLowerCase()] || null;
  }

  /**
   * Fallback industry code mapping (companies canon)
   */
  private static getFallbackIndustryCode(industry: string): string | null {
    const m: Record<string,string> = {
      'information technology & services':'96',
      'it services':'96',
      'computer software':'6',
      'software':'6',
      'management consulting':'47',
      'consulting':'47',
      'financial services':'43',
      'finance':'43',
      'hospital & health care':'46',
      'healthcare':'46',
      'education management':'45',
      'education':'45'
    };
    return m[industry.toLowerCase()] || null;
  }

  /**
   * Fallback size bucket letter mapping
   */
  private static getFallbackSizeBucketLetter(size: number): string | null {
    if (size <= 10) return 'A';            // 1-10
    if (size <= 50) return 'B';            // 11-50
    if (size <= 200) return 'C';           // 51-200
    if (size <= 500) return 'D';           // 201-500
    if (size <= 1000) return 'E';          // 501-1,000
    if (size <= 5000) return 'F';          // 1,001-5,000
    if (size <= 10000) return 'G';         // 5,001-10,000
    return 'H';                            // 10,001+
  }
}
