import pool from "./pgPool.ts";

export interface LinkedInSearchParams {
  keywords?: string;
  companySize?: string[];
  companyHqGeo?: string[];
  industry?: string[];
  title?: string[];
  network?: string[];
  geoUrn?: string[];
  f_E?: string[]; // Experience level for jobs
  f_WRA?: string[]; // Work arrangement for jobs
  f_I?: string[]; // Industry for jobs
  f_TPR?: string; // Time posted range for jobs
}

export interface NormalizedInput {
  company_name?: string | null;
  country?: string | null;
  industry?: string | null;
  company_size?: number | null;
  root?: 'people' | 'companies' | 'jobs' | 'posts';
  salient_tokens?: string[];
  job_title?: string | null;
  experience_level?: string | null;
  work_arrangement?: string | null;
  time_posted?: string | null;
}

export class LinkedInUrlBuilder {
  /**
   * Build LinkedIn search URL for companies
   */
  static buildCompanyUrl(params: LinkedInSearchParams): string {
    const baseUrl = "https://www.linkedin.com/search/results/companies/";
    const searchParams = new URLSearchParams();
    
    if (params.keywords) {
      searchParams.set("keywords", params.keywords);
    }
    
    if (params.companySize?.length) {
      searchParams.set("companySize", JSON.stringify(params.companySize));
    }
    
    if (params.companyHqGeo?.length) {
      searchParams.set("companyHqGeo", JSON.stringify(params.companyHqGeo));
    }
    
    if (params.industry?.length) {
      searchParams.set("industry", JSON.stringify(params.industry));
    }
    
    const queryString = searchParams.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  }

  /**
   * Build LinkedIn search URL for people
   */
  static buildPeopleUrl(params: LinkedInSearchParams): string {
    const baseUrl = "https://www.linkedin.com/search/results/people/";
    const searchParams = new URLSearchParams();
    
    if (params.keywords) {
      searchParams.set("keywords", params.keywords);
    }
    
    if (params.title?.length) {
      searchParams.set("title", JSON.stringify(params.title));
    }
    
    if (params.geoUrn?.length) {
      searchParams.set("geoUrn", JSON.stringify(params.geoUrn));
    }
    
    if (params.network?.length) {
      searchParams.set("network", JSON.stringify(params.network));
    }
    
    const queryString = searchParams.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  }

  /**
   * Build LinkedIn search URL for jobs
   */
  static buildJobsUrl(params: LinkedInSearchParams): string {
    const baseUrl = "https://www.linkedin.com/jobs/search/";
    const searchParams = new URLSearchParams();
    
    if (params.keywords) {
      searchParams.set("keywords", params.keywords);
    }
    
    if (params.f_E?.length) {
      searchParams.set("f_E", params.f_E.join(","));
    }
    
    if (params.f_WRA?.length) {
      searchParams.set("f_WRA", params.f_WRA.join(","));
    }
    
    if (params.f_I?.length) {
      searchParams.set("f_I", params.f_I.join(","));
    }
    
    if (params.f_TPR) {
      searchParams.set("f_TPR", params.f_TPR);
    }
    
    const queryString = searchParams.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  }

  /**
   * Build LinkedIn search URL for posts/content
   */
  static buildPostsUrl(params: LinkedInSearchParams): string {
    const baseUrl = "https://www.linkedin.com/search/results/content/";
    const searchParams = new URLSearchParams();
    
    if (params.keywords) {
      searchParams.set("keywords", params.keywords);
    }
    
    const queryString = searchParams.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  }

  /**
   * Resolve country name to LinkedIn geo code
   */
  static async resolveGeoCode(countryName: string): Promise<string | null> {
    if (!countryName?.trim()) return null;
    
    try {
      const { rows } = await pool.query(
        `SELECT code FROM vw_linkedin_geo_lookup 
         WHERE LOWER(name) = LOWER($1) AND kind = 'country' 
         LIMIT 1`,
        [countryName.trim()]
      );
      
      return rows.length ? rows[0].code : null;
    } catch (error) {
      console.error(`[GEO_RESOLVE] Error resolving geo code for "${countryName}":`, error);
      return null;
    }
  }

  /**
   * Resolve company size (number) to LinkedIn size bucket
   */
  static async resolveCompanySize(employeeCount: number): Promise<string | null> {
    if (!employeeCount || employeeCount <= 0) return null;
    
    try {
      const { rows } = await pool.query(
        `SELECT bucket FROM linkedin_company_size 
         WHERE $1 >= COALESCE(min_employees, 0) 
         AND $1 <= COALESCE(max_employees, 2147483647)
         ORDER BY bucket LIMIT 1`,
        [employeeCount]
      );
      
      return rows.length ? rows[0].bucket : null;
    } catch (error) {
      console.error(`[SIZE_RESOLVE] Error resolving company size for ${employeeCount}:`, error);
      return null;
    }
  }

  /**
   * Resolve industry name to LinkedIn industry code
   */
  static async resolveIndustryCode(industryName: string): Promise<string | null> {
    if (!industryName?.trim()) return null;
    
    try {
      const { rows } = await pool.query(
        `SELECT code FROM vw_linkedin_industry_lookup 
         WHERE LOWER(name) = LOWER($1) 
         LIMIT 1`,
        [industryName.trim()]
      );
      
      return rows.length ? rows[0].code : null;
    } catch (error) {
      console.error(`[INDUSTRY_RESOLVE] Error resolving industry code for "${industryName}":`, error);
      return null;
    }
  }

  /**
   * Resolve job experience level to LinkedIn code
   */
  static resolveExperienceLevel(level: string): string | null {
    const levelMap: Record<string, string> = {
      'entry': '1',
      'associate': '2', 
      'mid': '3',
      'senior': '4',
      'director': '5',
      'executive': '6'
    };
    
    return levelMap[level.toLowerCase()] || null;
  }

  /**
   * Resolve work arrangement to LinkedIn code
   */
  static resolveWorkArrangement(arrangement: string): string | null {
    const arrangementMap: Record<string, string> = {
      'on-site': '1',
      'remote': '2', 
      'hybrid': '3'
    };
    
    return arrangementMap[arrangement.toLowerCase()] || null;
  }

  /**
   * Resolve time posted range to LinkedIn code
   */
  static resolveTimePostedRange(timeRange: string): string | null {
    const timeMap: Record<string, string> = {
      'today': 'r86400',
      'week': 'r604800',
      'month': 'r2592000',
      'any': 'r86400' // Default to today
    };
    
    return timeMap[timeRange.toLowerCase()] || null;
  }


  /**
   * Resolve company size (number) to LinkedIn bucket (A-H)
   */
  static async resolveCompanySizeBucket(companySize: number): Promise<string | null> {
    try {
      const { rows } = await pool.query(
        `select bucket from linkedin_company_size
         where ($1 >= coalesce(min_employees, 0)) and ($1 <= coalesce(max_employees, 2147483647))
         order by bucket limit 1`,
        [companySize]
      );
      return rows.length ? String(rows[0].bucket) : null;
    } catch (error) {
      console.error(`[DB] Error resolving company size for "${companySize}":`, error);
      return null;
    }
  }

  /**
   * Process normalized input and generate LinkedIn search parameters
   */
  static async processNormalizedInput(
    normalized: NormalizedInput,
    searchType: 'companies' | 'people' | 'jobs' | 'posts'
  ): Promise<LinkedInSearchParams> {
    const params: LinkedInSearchParams = {};
    
    // Set keywords
    if (normalized.company_name) {
      params.keywords = normalized.company_name;
    }
    
    // Process based on search type
    switch (searchType) {
      case 'companies':
        if (normalized.country) {
          const geoCode = await this.resolveGeoCode(normalized.country);
          if (geoCode) {
            params.companyHqGeo = [geoCode];
          }
        }
        
        if (normalized.company_size) {
          const sizeBucket = await this.resolveCompanySize(normalized.company_size);
          if (sizeBucket) {
            params.companySize = [sizeBucket];
          }
        }
        
        if (normalized.industry) {
          const industryCode = await this.resolveIndustryCode(normalized.industry);
          if (industryCode) {
            params.industry = [industryCode];
          }
        }
        break;
        
      case 'people':
        if (normalized.job_title) {
          params.title = [normalized.job_title];
        }
        
        if (normalized.country) {
          const geoCode = await this.resolveGeoCode(normalized.country);
          if (geoCode) {
            params.geoUrn = [geoCode];
          }
        }
        break;
        
      case 'jobs':
        if (normalized.job_title) {
          params.keywords = normalized.job_title;
        }
        
        if (normalized.experience_level) {
          const expCode = this.resolveExperienceLevel(normalized.experience_level);
          if (expCode) {
            params.f_E = [expCode];
          }
        }
        
        if (normalized.work_arrangement) {
          const workCode = this.resolveWorkArrangement(normalized.work_arrangement);
          if (workCode) {
            params.f_WRA = [workCode];
          }
        }
        
        if (normalized.industry) {
          const industryCode = await this.resolveIndustryCode(normalized.industry);
          if (industryCode) {
            params.f_I = [industryCode];
          }
        }
        
        if (normalized.time_posted) {
          const timeCode = this.resolveTimePostedRange(normalized.time_posted);
          if (timeCode) {
            params.f_TPR = timeCode;
          }
        }
        break;
        
      case 'posts':
        // Posts only use keywords
        break;
    }
    
    return params;
  }

  /**
   * Generate complete LinkedIn URL from normalized input
   */
  static async generateUrl(
    normalized: NormalizedInput,
    searchType: 'companies' | 'people' | 'jobs' | 'posts'
  ): Promise<string> {
    const params = await this.processNormalizedInput(normalized, searchType);
    
    switch (searchType) {
      case 'companies':
        return this.buildCompanyUrl(params);
      case 'people':
        return this.buildPeopleUrl(params);
      case 'jobs':
        return this.buildJobsUrl(params);
      case 'posts':
        return this.buildPostsUrl(params);
      default:
        throw new Error(`Unsupported search type: ${searchType}`);
    }
  }
}

/**
 * Log unmapped input for future alias addition
 */
export async function logUnmappedInput(
  source: string,
  category: string,
  facetKey: string,
  inputValue: string,
  userId?: string,
  sessionId?: string,
  context?: any
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO facet_unmapped_log(source, category, facet_key, input_value, user_id, session_id, context)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [source, category, facetKey, inputValue, userId || null, sessionId || null, context ? JSON.stringify(context) : null]
    );
  } catch (error) {
    console.error(`[UNMAPPED_LOG] Error logging unmapped input:`, error);
  }
}
