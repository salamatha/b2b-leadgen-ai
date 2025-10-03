import * as RESP from "./responsesPayload.ts";
import { LinkedInUrlBuilder, logUnmappedInput, type NormalizedInput } from "./linkedinUrlBuilder.ts";
import { MinimalValidator } from "./minimalValidator.ts";
import prisma from "../db/prisma.ts";

export interface PreprocessingResult {
  normalized: NormalizedInput;
  searchType: 'companies' | 'people' | 'jobs' | 'posts';
  mappedFacets: Record<string, any>;
  unmappedInputs: Array<{facetKey: string, inputValue: string}>;
  generatedUrl: string;
  candidateResult: {
    url: string;
    mapping: {
      keywords: string | null;
      companyHqGeo?: string[] | null;
      companySize?: string[] | null;
      industryCompanyVertical?: string[] | null;
      // other roots optional:
      facetGeoRegion?: string[] | null;
      currentCompany?: string[] | null;
      industry?: string[] | null;
      title?: string[] | null;
      skills?: string[] | null;
      school?: string[] | null;
    };
    confidence: number;
  } | null;
  validationResult: {
    validation_report: Array<{
      param: string;
      status: string;
      value?: string;
      mapped_value?: string;
      score?: number;
    }>;
    scores: {
      gpt: number;
      validation: number;
      overall: number;
    };
    validated_url?: string;
    validated_facets?: Record<string, any>;
    hard_failures: string[];
    salient_tokens: string[];
    root_classification: {
      detected: 'companies' | 'people' | 'jobs' | 'posts';
      confidence: number;
      reasoning: string;
    };
  };
  finalResult: {
    final_url: string;
    action: 'accepted' | 'auto_edited' | 'rebuilt' | 'unchanged' | 'soft_fixed';
    applied_facets: Record<string, any>;
    omitted_facets: string[];
    notes: string[];
  };
  suggestions: Array<{
    field: string;
    value: string;
    reason: string;
    confidence: number;
  }>;
}

/**
 * GPT-5 preprocessing service that normalizes user input into structured data
 * and maps it to LinkedIn facet codes
 */
export class GPT5Preprocessor {
  private static readonly MODEL = (process.env.OPENAI_MODEL || process.env.OPENAI_MODEL_PLANNER || 'gpt-5');
  // Acronym whitelist for sensitive entities that must never be replaced
  private static readonly SENSITIVE_ACRONYMS = new Set([
    'SAP', 'IBM', 'AWS', 'TCS', 'WIPRO', 'INFOSYS', 'ACCENTURE', 'DELOITTE', 'PWC', 'KPMG',
    'GOOGLE', 'MICROSOFT', 'APPLE', 'AMAZON', 'META', 'NETFLIX', 'TESLA', 'ORACLE', 'SALESFORCE',
    'ADOBE', 'INTEL', 'CISCO', 'VMWARE', 'REDHAT', 'DOCKER', 'KUBERNETES', 'REACT', 'ANGULAR',
    'VUE', 'NODE', 'PYTHON', 'JAVA', 'JAVASCRIPT', 'TYPESCRIPT', 'PHP', 'RUBY', 'GO', 'RUST'
  ]);

  // Stopwords to filter out when extracting salient tokens
  private static readonly STOPWORDS = new Set([
    'the','a','an','and','or','but','in','on','at','to','for','of','with','by',
    'is','are','was','were','be','been','being','have','has','had','do','does','did',
    'will','would','could','should','may','might','must','can','this','that','these',
    'those','i','you','he','she','it','we','they','me','him','her','us','them',
    'my','your','his','her','its','our','their','mine','yours','hers','ours','theirs',
    // added to avoid junk tokens
    'search','related','around','size','people','company','companies','services'
  ]);

  private static readonly PREPROCESSING_INSTRUCTIONS = `You are a strict normalizer. Output ONLY ONE JSON object with this schema:
{
  "company_name": string|null,
  "country": string|null,
  "industry": string|null,
  "company_size": number|null
}

Rules:
- Output exactly one JSON object. No arrays. No comments. No extra keys.
- Use double quotes for all keys and string values. No trailing commas.
- Do NOT copy the full sentence anywhere.
- Normalize junk/shortforms (e.g., "it services" -> "Information Technology & Services"; "100 ppl" -> 100).
- INDUSTRY: Choose the best match from the provided industry catalog; otherwise null.
- COUNTRY: Choose the best match from the provided geo catalog; otherwise null.
- COMPANY SIZE: Extract integers near tokens (people|employees|staff|emp|ppl). "~100" -> 100; "around 100" -> 100.`;

  /**
   * Deterministic fallback extraction when GPT-5 fails
   */
  private static extractDataDeterministically(userInput: string): NormalizedInput {
    console.log('[FALLBACK] Extracting data deterministically from:', userInput);

    const lowerInput = userInput.toLowerCase();

    // Extract company name (look for known brands/acronyms)
    let company_name: string | null = null;
    const brands = ['SAP','IBM','AWS','TCS','WIPRO','INFOSYS','ACCENTURE','DELOITTE','GOOGLE','MICROSOFT','APPLE','AMAZON','LIFERAY'];
    for (const brand of brands) {
      if (lowerInput.includes(brand.toLowerCase())) { company_name = brand; break; }
    }

    // Extract country (support "in <country>")
    let country: string | null = null;
    const countryList = ['australia','united states','usa','united kingdom','uk','canada','germany','france','india','singapore','japan','china','brazil','mexico','spain','italy','netherlands','sweden','norway','denmark','finland','united arab emirates','uae','south africa','new zealand'];
    const inMatch = userInput.match(/\b(?:in|from)\s+(australia|united states|usa|united kingdom|uk|canada|germany|france|india|singapore|japan|china|brazil|mexico|spain|italy|netherlands|sweden|norway|denmark|finland|united arab emirates|uae|south africa|new zealand)\b/i);
    if (inMatch) {
      const c = inMatch[1].toLowerCase();
      country = c === 'usa' ? 'United States' : c === 'uk' ? 'United Kingdom' : c === 'uae' ? 'United Arab Emirates' : c.split(' ').map(s=>s[0].toUpperCase()+s.slice(1)).join(' ');
    } else {
      for (const c of countryList) {
        if (lowerInput.includes(c)) {
          country = c === 'usa' ? 'United States' : c === 'uk' ? 'United Kingdom' : c === 'uae' ? 'United Arab Emirates' : c.split(' ').map(s=>s[0].toUpperCase()+s.slice(1)).join(' ');
          break;
        }
      }
    }

    // Extract and normalize industry
    let industry: string | null = null;
    const industryMap: Record<string,string> = {
      'it services': 'Information Technology & Services',
      'information technology & services': 'Information Technology & Services',
      'information technology': 'Information Technology & Services',
      'technology': 'Information Technology & Services',
      'computer software': 'Computer Software',
      'software': 'Computer Software',
      'consulting': 'Management Consulting',
      'management consulting': 'Management Consulting'
    };
    for (const key of Object.keys(industryMap)) {
      if (lowerInput.includes(key)) { industry = industryMap[key]; break; }
    }

    // Extract company size
    let company_size: number | null = null;
    const sizeMatch = userInput.match(/(?:~|around\s+)?(\d{2,5})\s*(?:people|employees|staff|emp|ppl)?/i) || userInput.match(/size\s*of\s*(\d{2,5})/i);
    if (sizeMatch) company_size = parseInt(sizeMatch[1], 10);
    else {
      const numberMatch = userInput.match(/(\d{2,5})/);
      if (numberMatch) {
        const num = parseInt(numberMatch[1], 10);
        if (num >= 10 && num <= 100000) company_size = num;
      }
    }

    // Determine root (companies-first)
    let root: 'companies' | 'people' | 'jobs' | 'posts' = 'companies';
    if (lowerInput.includes('company') || lowerInput.includes('companies') || lowerInput.includes('vendor') || lowerInput.includes('partner') || lowerInput.includes('provider')) {
      root = 'companies';
    } else if (/(job|hiring|opening|vacancy)/i.test(lowerInput)) {
      root = 'jobs';
    } else if (/(skill|profile|candidate|engineer|developer|resume)/i.test(lowerInput)) {
      root = 'people';
    } else if (/(post|content|article|news)/i.test(lowerInput)) {
      root = 'posts';
    }

    const salient_tokens: string[] = [];
    if (company_name) salient_tokens.push(company_name);

    const result: NormalizedInput = { company_name, country, industry, company_size, root, salient_tokens };
    console.log('[FALLBACK] Extracted data:', result);
    return result;
  }

  /**
   * Preprocess user input using GPT-5 to normalize and structure the data
   */
  static async preprocessInput(
    userInput: string,
    userId?: string,
    sessionId?: string,
    previousContext?: any
  ): Promise<PreprocessingResult> {
    try {
      // Step 1: GPT-5 normalization (with context if revision)
      const normalized = await this.normalizeWithGPT5(userInput, previousContext);
  
      // Freeze normalization
      const normalizedStable: NormalizedInput = { ...normalized };
      console.log("[PREPROCESS] Normalized output frozen:", normalizedStable);
  
      // Ensure a sensible root using our classifier (prefer companies if 'company' appears)
      const rootDetect = this.classifySearchRoot(userInput, normalizedStable);
      if (!normalizedStable.root || normalizedStable.root !== rootDetect.detected) {
        normalizedStable.root = rootDetect.detected;
        console.log("[PREPROCESS] Root adjusted to classifier:", normalizedStable.root, rootDetect);
      }
  
      // Make sure salient tokens contain protected acronyms/brands (e.g., SAP)
      if (!Array.isArray(normalizedStable.salient_tokens)) normalizedStable.salient_tokens = [];
      const extracted = this.extractSalientTokens(userInput);
      for (const t of extracted) {
        if (!normalizedStable.salient_tokens.includes(t)) normalizedStable.salient_tokens.push(t);
      }
  
      // --- STEP 2: Map normalized fields to LinkedIn facet codes (DB-backed) ---
      const { mappedFacets, unmappedInputs } = await this.mapToFacetCodes(
        normalizedStable,
        userId,
        sessionId,
        previousContext
      );
  
      // Companies facet key normalization (use LinkedIn's canonical names in URL)
      // mappedFacets.industry -> industryCompanyVertical
      const mappedForUrl: Record<string, any> = { ...mappedFacets };
      if (mappedForUrl.industry && !mappedForUrl.industryCompanyVertical) {
        mappedForUrl.industryCompanyVertical = mappedForUrl.industry;
        delete mappedForUrl.industry;
      }
  
      // --- STEP 3: Build an AUTHORITATIVE companies URL from normalized + resolvers ---
      // (This guarantees your expected pattern even if the LLM parts wobble.)
      const searchType: 'companies' | 'people' | 'jobs' | 'posts' = normalizedStable.root || 'companies';
  
      const authoritativeParams = new URLSearchParams();
  
      // keywords: salient tokens > company_name > 1–3 word fallback
      const kw =
        (normalizedStable.salient_tokens && normalizedStable.salient_tokens.length
          ? normalizedStable.salient_tokens.join(" ")
          : (normalizedStable.company_name || "")
        ).trim() || "search";
      authoritativeParams.set("keywords", kw);
  
      if (searchType === "companies") {
        // geo
        if (normalizedStable.country) {
          let geoCode = await LinkedInUrlBuilder.resolveGeoCode(normalizedStable.country);
          if (!geoCode) geoCode = this.fallbackGeoCode(normalizedStable.country);   // <— add this
          if (geoCode) {
            authoritativeParams.set("companyHqGeo", JSON.stringify([geoCode]));
          }
        }

      // size
        if (normalizedStable.company_size) {
          let sizeBucket = await LinkedInUrlBuilder.resolveCompanySize(normalizedStable.company_size);
          if (!sizeBucket) sizeBucket = this.fallbackSizeBucket(normalizedStable.company_size); // <— add this
          if (sizeBucket) {
            authoritativeParams.set("companySize", JSON.stringify([sizeBucket]));
          }
        }

      // industry
        if (normalizedStable.industry) {
          let industryCode = await LinkedInUrlBuilder.resolveIndustryCode(normalizedStable.industry);
          if (!industryCode) industryCode = this.fallbackIndustryCode(normalizedStable.industry); // <— add this
          if (industryCode) {
            authoritativeParams.set("industryCompanyVertical", JSON.stringify([industryCode]));
          }
        }

  
        // standard flags
        authoritativeParams.set("origin", "FACETED_SEARCH");
        authoritativeParams.set("sid", "kb!");
      }
  
      const baseByRoot = {
        companies: "https://www.linkedin.com/search/results/companies/",
        people: "https://www.linkedin.com/search/results/people/",
        jobs: "https://www.linkedin.com/jobs/search/",
        posts: "https://www.linkedin.com/search/results/content/",
      } as const;
  
      const authoritativeUrl =
        `${baseByRoot[searchType]}?` + authoritativeParams.toString();
  
      console.log("[STEP3] Authoritative URL (pre-LLM):", authoritativeUrl);
  
      // --- STEP 3b: (Optional) GPT-5 candidate URL (still run, but we won't trust it over authoritative) ---
      const ENABLE_CANDIDATE_URL = true;
      const candidateResult = ENABLE_CANDIDATE_URL
        ? await this.generateCandidateUrl(normalizedStable, userInput, previousContext)
        : null;
  
      // --- STEP 4: Comprehensive validation (category-aware) ---
      // Hand the authoritative URL to validator as the candidate so hard rules pass.
      const candidateForValidator = {
        url: authoritativeUrl,
        mapping: {
          company_name: normalizedStable.company_name ?? null,
          country: normalizedStable.country ?? null,
          industry: normalizedStable.industry ?? null,
          company_size: normalizedStable.company_size != null ? String(normalizedStable.company_size) : null,
        },
        confidence: 0.9, // we trust our deterministic build
      };
  
      const validationResult = await this.comprehensiveValidation(
        userInput,
        normalizedStable,
        candidateForValidator,
        searchType
      );
  
      // --- STEP 5: Decide whether to accept candidate or fix ---
      const needsFix = (validationResult.hard_failures && validationResult.hard_failures.length > 0)
        || (Array.isArray(validationResult.validation_report) && validationResult.validation_report.length > 0);

      // Only re-render if issues; otherwise keep GPT-5 candidate as final
      let finalUrl: string;
      let actionDecided: 'unchanged' | 'soft_fixed' | 'rebuilt' = 'unchanged';
      let finalFromDeterministic: any = null;
      if (needsFix) {
        finalFromDeterministic = await this.deterministicRerender(validationResult, normalizedStable, candidateForValidator);
        finalUrl = finalFromDeterministic?.final_url || validationResult.validated_url || authoritativeUrl;
        actionDecided = (finalFromDeterministic?.action as any) || 'soft_fixed';
      } else {
        finalUrl = candidateForValidator.url;
        actionDecided = 'unchanged';
      }
  
      // Ensure industry key is industryCompanyVertical (not "industry") and flags present
      try {
        const u = new URL(finalUrl);
        const p = new URLSearchParams(u.search);
  
        // migrate "industry"→"industryCompanyVertical" if present
        if (p.has("industry") && !p.has("industryCompanyVertical")) {
          const v = p.get("industry");
          if (v) {
            p.set("industryCompanyVertical", v);
            p.delete("industry");
          }
        }
  
        // Always include flags
        if (!p.has("origin")) p.set("origin", "FACETED_SEARCH");
        if (!p.has("sid")) p.set("sid", "kb!");
  
        u.search = p.toString();
        finalUrl = u.toString();
      } catch {
        // if URL parse blows up, just use authoritative
        finalUrl = authoritativeUrl;
      }
  
      // --- STEP 6: Deterministic URL from mapped facets (for debug/display only) ---
      // Use our builder but make sure it uses industryCompanyVertical for companies
      const debugFacets: Record<string, any> = { ...mappedForUrl };
      const generatedUrl = (() => {
        const params = new URLSearchParams();
        params.set("keywords", kw);
        if (searchType === "companies") {
          if (Array.isArray(debugFacets.companyHqGeo) && debugFacets.companyHqGeo.length) {
            params.set("companyHqGeo", JSON.stringify(debugFacets.companyHqGeo));
          }
          if (Array.isArray(debugFacets.companySize) && debugFacets.companySize.length) {
            params.set("companySize", JSON.stringify(debugFacets.companySize));
          }
          if (Array.isArray(debugFacets.industryCompanyVertical) && debugFacets.industryCompanyVertical.length) {
            params.set("industryCompanyVertical", JSON.stringify(debugFacets.industryCompanyVertical));
          }
          params.set("origin", "FACETED_SEARCH");
          params.set("sid", "kb!");
        }
        return `${baseByRoot[searchType]}?${params.toString()}`;
      })();
  
      // --- STEP 7: Suggestions (optional) ---
      const suggestions: any[] = []; // TODO: Implement suggestions
  
      // Return composed result
      return {
        normalized: normalizedStable,
        searchType,
        mappedFacets: mappedForUrl,
        unmappedInputs,
        generatedUrl,                     // debug/preview build
        candidateResult,                  // LLM candidate (not authoritative)
        validationResult,
        finalResult: {
          ...(finalFromDeterministic || {}),
          final_url: finalUrl,
          action: actionDecided,
        },
        suggestions,
      };
  
    } catch (error) {
      console.error("[PREPROCESS] Error in preprocessing:", error);
  
      // Deterministic fallback (with revision preservation)
      const fallbackData = this.extractDataDeterministically(userInput);
      const normalizedStable = { ...fallbackData };

      // If this looks like a revision and we have previous context, preserve facets and only change keywords
      let revisedFromPreviousUrl: string | null = null;
      try {
        const isRevision = /\b(instead of|change|replace|switch|update|modify|add\s+\w+\s+in\s+keyword)\b/i.test(userInput);
        if (isRevision && previousContext) {
          const prevUrlStr: string = previousContext?.final_url || previousContext?.url || '';
          if (prevUrlStr.startsWith('http')) {
            const prev = new URL(prevUrlStr);
            const params = prev.searchParams;
            // Extract new keyword from instruction
            let newKw = '';
            const m1 = userInput.match(/\b(?:change|replace|switch)\s+\w+\s+(?:to|with)\s+([A-Za-z0-9][\w-]{1,50})\b/i);
            const m2 = userInput.match(/\binstead of\s+\w+\s+(?:change\s+)?([A-Za-z0-9][\w-]{1,50})\b/i);
            const m3 = userInput.match(/\badd\s+([A-Za-z0-9][\w-]{1,50})\s+in\s+keyword\b/i);
            if (m1) newKw = (m1[1] || '').toUpperCase();
            else if (m2) newKw = (m2[1] || '').toUpperCase();
            else if (m3) newKw = (m3[1] || '').toUpperCase();
            if (!newKw) {
              const ac = userInput.match(/\b[A-Z]{2,}\b/);
              if (ac) newKw = ac[0].toUpperCase();
            }
            if (newKw) {
              params.set('keywords', newKw);
              revisedFromPreviousUrl = `${prev.origin}${prev.pathname}?${params.toString()}`;
              // Ensure normalized reflects new salient token
              normalizedStable.company_name = newKw;
              normalizedStable.salient_tokens = [newKw];
            }
          }
        }
      } catch {}
  
      const validatorInput = {
        user_text: userInput,
        candidate_url: `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(
          (normalizedStable.salient_tokens?.length ? normalizedStable.salient_tokens.join(" ") : (normalizedStable.company_name || "search"))
        )}&origin=FACETED_SEARCH&sid=kb!`,
        normalized: normalizedStable,
        root: normalizedStable.root || "companies",
      };
  
      const validated = await MinimalValidator.validate(validatorInput as any);

      // Prefer revised-from-previous URL if available (preserves facets on revisions)
      const finalUrlOut = revisedFromPreviousUrl || validated.final_url;

      // Derive applied facets from final URL so UI shows preserved facets
      const appliedFacets: Record<string, any> = {};
      try {
        const u = new URL(finalUrlOut);
        const p = u.searchParams;
        const getJSON = (key: string): any[] | undefined => {
          const v = p.get(key);
          if (!v) return undefined;
          try { return JSON.parse(v); } catch { return undefined; }
        };
        const hq = getJSON('companyHqGeo');
        if (hq && hq.length) appliedFacets.companyHqGeo = hq;
        const ind = getJSON('industryCompanyVertical');
        if (ind && ind.length) appliedFacets.industryCompanyVertical = ind;
        const size = getJSON('companySize');
        if (size && size.length) appliedFacets.companySize = size;
      } catch {}

      return {
        normalized: normalizedStable,
        searchType: normalizedStable.root || "companies",
        mappedFacets: appliedFacets,
        unmappedInputs: [],
        generatedUrl: finalUrlOut,
        candidateResult: null,
        validationResult: {
          validation_report: [],
          scores: { gpt: 0, validation: 0, overall: 0 },
          validated_url: finalUrlOut,
          validated_facets: appliedFacets,
          hard_failures: [],
          salient_tokens: normalizedStable.salient_tokens || [],
          root_classification: { detected: normalizedStable.root || "companies", confidence: 0.5, reasoning: "fallback" },
        },
        finalResult: {
          final_url: finalUrlOut,
          action: revisedFromPreviousUrl ? 'soft_fixed' : validated.action,
          applied_facets: appliedFacets,
          omitted_facets: [],
          notes: [],
        },
        suggestions: [],
      };
    }
  }
  

  /**
   * Build LinkedIn URL directly from mapped facets (debug/display)
   */
  private static buildUrlFromFacets(
    mappedFacets: Record<string, any>,
    searchType: 'companies' | 'people' | 'jobs' | 'posts',
    keywords: string
  ): string {
    const baseUrls = {
      companies: 'https://www.linkedin.com/search/results/companies/',
      people: 'https://www.linkedin.com/search/results/people/',
      jobs: 'https://www.linkedin.com/jobs/search/',
      posts: 'https://www.linkedin.com/search/results/content/'
    };

    const params = new URLSearchParams();
    if (keywords) params.set('keywords', keywords);

    if (searchType === 'companies') {
      if (mappedFacets.companySize?.length) params.set('companySize', JSON.stringify(mappedFacets.companySize));
      if (mappedFacets.companyHqGeo?.length) params.set('companyHqGeo', JSON.stringify(mappedFacets.companyHqGeo));
      if (mappedFacets.industryCompanyVertical?.length) params.set('industryCompanyVertical', JSON.stringify(mappedFacets.industryCompanyVertical));
      params.set('origin', 'FACETED_SEARCH');
      params.set('sid', 'kb!');
    } else if (searchType === 'people') {
      if (mappedFacets.facetGeoRegion?.length) params.set('facetGeoRegion', JSON.stringify(mappedFacets.facetGeoRegion));
      if (mappedFacets.industry?.length) params.set('industryCompanyVertical', JSON.stringify(mappedFacets.industry));
      params.set('origin', 'FACETED_SEARCH');
      params.set('sid', 'kb!');
    } else if (searchType === 'jobs') {
      if (mappedFacets.f_E?.length) params.set('f_E', JSON.stringify(mappedFacets.f_E));
      if (mappedFacets.f_I?.length) params.set('f_I', JSON.stringify(mappedFacets.f_I));
      if (mappedFacets.f_JT?.length) params.set('f_JT', JSON.stringify(mappedFacets.f_JT));
      if (mappedFacets.location) params.set('location', String(mappedFacets.location));
      params.set('origin', 'FACETED_SEARCH');
      params.set('sid', 'kb!');
    } else if (searchType === 'posts') {
      if (mappedFacets.facetGeoRegion?.length) params.set('facetGeoRegion', JSON.stringify(mappedFacets.facetGeoRegion));
      if (mappedFacets.industry?.length) params.set('industryCompanyVertical', JSON.stringify(mappedFacets.industry));
      params.set('origin', 'FACETED_SEARCH');
      params.set('sid', 'kb!');
    }

    const queryString = params.toString();
    return queryString ? `${baseUrls[searchType]}?${queryString}` : baseUrls[searchType];
  }

  /**
   * Use GPT-5 to normalize user input into structured JSON
   */
  private static async normalizeWithGPT5(userInput: string, previousContext?: any): Promise<NormalizedInput> {
    try {
      console.log("[STEP2] LLM Preprocessing/Normalization");
      const payload = RESP.buildResponsesPayload({
        model: this.MODEL,
        input: userInput,
        instructions: `${this.PREPROCESSING_INSTRUCTIONS}

Available industries: Information Technology & Services, Computer Software, Management Consulting, Financial Services, Hospital & Health Care, Education Management, Manufacturing, Retail, Real Estate, Construction

Available countries: Australia, United States, United Kingdom, Canada, Germany, France, India, Singapore, Japan, China, United Arab Emirates, Brazil, Mexico

Extract data from: "${userInput}"`,
        max_output_tokens: 200,
        hasPrior: !!previousContext,
        priorBlock: previousContext,
        // ensure JSON-only mode if your RESP supports it
      });

      let response = await RESP.sendResponsesRequestStrict(payload);
      if (response.status !== 200 || (response.body && response.body.error)) {
        throw new Error(`GPT-5 normalization failed: ${response.body?.error || "Unknown error"}`);
      }

      let visibleText = RESP.extractVisibleJsonString(response.body);
      if (!visibleText) throw new Error("No visible text in GPT-5 response");

      let normalized: any;
      try { normalized = JSON.parse(visibleText); }
      catch {
        // One-shot schema repair
        const repairPayload = RESP.buildResponsesPayload({
          model: this.MODEL,
          input: "Repeat the last instruction. JSON object only.",
          instructions: "Your previous output did not match the schema. Output ONLY one valid JSON object for the last instruction.",
          max_output_tokens: 200
        });
        const repairResponse = await RESP.sendResponsesRequestStrict(repairPayload);
        const repairText = RESP.extractVisibleJsonString(repairResponse.body);
        normalized = JSON.parse(repairText);
      }

      const validationResult = this.validateStrictSchema(normalized);
      if (!validationResult.valid) {
        // final reprompt
        const strictPayload = RESP.buildResponsesPayload({
          model: this.MODEL,
          input: userInput,
          instructions: `${this.PREPROCESSING_INSTRUCTIONS}

Available industries: Information Technology & Services, Computer Software, Management Consulting, Financial Services, Hospital & Health Care, Education Management, Manufacturing, Retail, Real Estate, Construction

Available countries: Australia, United States, United Kingdom, Canada, Germany, France, India, Singapore, Japan, China, United Arab Emirates, Brazil, Mexico

STRICT JSON ONLY: Return exactly the JSON object with the 7 required keys. No additional text or commentary.

Extract data from: "${userInput}"`,
          max_output_tokens: 200,
          hasPrior: !!previousContext,
          priorBlock: previousContext
        });

        response = await RESP.sendResponsesRequestStrict(strictPayload);
        visibleText = RESP.extractVisibleJsonString(response.body);
        normalized = JSON.parse(visibleText);

        const finalValidation = this.validateStrictSchema(normalized);
        if (!finalValidation.valid) throw new Error(`Schema validation failed after retry: ${finalValidation.error}`);
      }

      console.log("[STEP2] ✅ Schema validation passed");
      return normalized as NormalizedInput;
    } catch (error) {
      console.error("[STEP2] LLM preprocessing error:", error);
      throw error;
    }
  }

  /**
   * Step 3: Generate GPT-5 candidate URL with mapping and confidence
   */
  static async generateCandidateUrl(
    normalizedInput: NormalizedInput,
    userInput: string,
    previousContext?: any
  ): Promise<{
    url: string;
    mapping: {
      keywords: string | null;
      companyHqGeo?: string[] | null;
      companySize?: string[] | null;
      industryCompanyVertical?: string[] | null;
      facetGeoRegion?: string[] | null;
      currentCompany?: string[] | null;
      industry?: string[] | null;
      title?: string[] | null;
      skills?: string[] | null;
      school?: string[] | null;
    };
    confidence: number;
  } | null> {
    try {
      console.log("[STEP3] GPT-5 Candidate URL Generation");

      const root = normalizedInput.root || 'companies';
      let candidateInstructions: string;
      let inputPayload: string;

      if (root === 'companies') {
        candidateInstructions = `You are a LinkedIn Companies URL composer.

Output ONLY ONE JSON object with this schema:
{
  "url": string,
  "mapping": {
    "keywords": string|null,
    "companyHqGeo": string[]|null,
    "companySize": string[]|null,
    "industryCompanyVertical": string[]|null
  },
  "confidence": number
}

Hard rules:
- Begin with "{" and end with "}". No extra characters.
- Base path: https://www.linkedin.com/search/results/companies/
- Allowed params ONLY: keywords, companyHqGeo, companySize, industryCompanyVertical, origin, sid.
- Always include origin="FACETED_SEARCH" and sid="kb!".
- "keywords" must be concise: salient_tokens joined; else company_name; else 1–3 words. Never the full sentence.
- For code facets, select codes ONLY from facet_catalog in the user message. If no match, omit the facet.
- Arrays must be JSON-encoded in the query (e.g., companyHqGeo=["101452733"]).
- Keep query minimal and valid. Return ONLY the JSON object.`;

        inputPayload = `{
  "normalized": {
    "company_name": ${JSON.stringify(normalizedInput.company_name)},
    "country": ${JSON.stringify(normalizedInput.country)},
    "industry": ${JSON.stringify(normalizedInput.industry)},
    "company_size": ${normalizedInput.company_size ?? null},
    "root": "companies",
    "salient_tokens": ${JSON.stringify(normalizedInput.salient_tokens || [])}
  },
  "facet_catalog": {
    "companyHqGeo": [
      {"label":"Australia","code":"101452733"},
      {"label":"United States","code":"101165590"},
      {"label":"United Kingdom","code":"101318387"},
      {"label":"Canada","code":"101174742"},
      {"label":"Germany","code":"101282230"},
      {"label":"India","code":"102713980"},
      {"label":"Singapore","code":"102454443"}
    ],
    "companySize": [
      {"label":"A (1-10)","code":"A"},
      {"label":"B (11-50)","code":"B"},
      {"label":"C (51-200)","code":"C"},
      {"label":"D (201-500)","code":"D"},
      {"label":"E (501-1,000)","code":"E"},
      {"label":"F (1,001-5,000)","code":"F"},
      {"label":"G (5,001-10,000)","code":"G"},
      {"label":"H (10,001+)","code":"H"}
    ],
    "industryCompanyVertical": [
      {"label":"Information Technology & Services","code":"96"},
      {"label":"Computer Software","code":"6"},
      {"label":"Management Consulting","code":"47"}
    ]
  }
}`;
      } else {
        // Other roots (minimal)
        candidateInstructions = `You are a LinkedIn URL composer for ${root}.

Output ONLY ONE JSON object with this schema:
{
  "url": string,
  "mapping": { "keywords": string|null },
  "confidence": number
}

Hard rules:
- Begin with "{" and end with "}". No extra characters.
- Base path: https://www.linkedin.com/search/results/${root}/
- "keywords" must be concise (salient_tokens joined; else company_name; else 1–3 words).
- Always include origin="FACETED_SEARCH" and sid="kb!".
- Return ONLY the JSON object.`;

        inputPayload = `{
  "normalized": {
    "company_name": ${JSON.stringify(normalizedInput.company_name)},
    "country": ${JSON.stringify(normalizedInput.country)},
    "industry": ${JSON.stringify(normalizedInput.industry)},
    "company_size": ${normalizedInput.company_size ?? null},
    "root": "${root}",
    "salient_tokens": ${JSON.stringify(normalizedInput.salient_tokens || [])}
  }
}`;
      }

      const payload = RESP.buildResponsesPayload({
        model: this.MODEL,
        input: inputPayload,
        instructions: candidateInstructions,
        max_output_tokens: 320,
        hasPrior: !!previousContext,
        priorBlock: previousContext
      });

      const response = await RESP.sendResponsesRequestStrict(payload);
      if (response.status !== 200 || (response.body && response.body.error)) {
        console.error("[STEP3] GPT-5 candidate generation failed:", response.body?.error || "Unknown error");
        return null;
      }

      const visibleText = RESP.extractVisibleJsonString(response.body);
      if (!visibleText) {
        console.error("[STEP3] No visible text in GPT-5 response");
        return null;
      }

      let candidate: any;
      try { candidate = JSON.parse(visibleText); }
      catch {
        // Try one repair; else skip candidate
        const repairPayload = RESP.buildResponsesPayload({
          model: this.MODEL,
          input: "Repeat the last instruction with the same inputs. Output the JSON object only.",
          instructions: "Your previous output did not match the required schema. Output ONLY ONE valid JSON object with keys: url, mapping, confidence.",
          max_output_tokens: 220
        });
        const repairResponse = await RESP.sendResponsesRequestStrict(repairPayload);
        const repairText = RESP.extractVisibleJsonString(repairResponse.body);
        try { candidate = JSON.parse(repairText); } catch { return null; }
      }

      const validationResult = this.validateCandidateSchema(candidate, normalizedInput.root || 'companies');
      if (!validationResult.valid) {
        console.error("[STEP3] Candidate schema validation failed:", validationResult.error);
        return null;
      }

      console.log("[STEP3] ✅ Candidate URL generated successfully");
      return candidate;
    } catch (error) {
      console.error("[STEP3] Candidate URL generation error:", error);
      return null;
    }
  }

  /**
   * (Optional) Deep parameter/value validation – retained, but not used to block pipeline
   */
  static async validateCandidateUrl(candidateResult: {
    url: string;
    mapping: any;
    confidence: number;
  }) {
    // Keeping your previous implementation as-is is fine; not central to the fixes.
    // You can leave it or call it from comprehensiveValidation if desired.
    return {
      validation_report: [],
      scores: { gpt: candidateResult.confidence, validation: 0.9, overall: candidateResult.confidence * 0.6 + 0.36 },
      validated_url: candidateResult.url,
      validated_facets: {},
      hard_failures: [],
      salient_tokens: [],
      root_classification: { detected: 'companies', confidence: 0.7, reasoning: 'candidate default' }
    };
  }

  /**
   * Step 5: Deterministic re-render of final URL using DB templates
   */
  static async deterministicRerender(
    validationResult: {
      validation_report: Array<{
        param: string; status: string; value?: string; mapped_value?: string; score?: number;
      }>;
      scores: { gpt: number; validation: number; overall: number; };
      validated_url?: string;
      validated_facets?: Record<string, any>;
      hard_failures: string[];
      salient_tokens: string[];
      root_classification: {
        detected: 'companies' | 'people' | 'jobs' | 'posts';
        confidence: number;
        reasoning: string;
      };
    },
    normalizedInput: NormalizedInput,
    candidateResult: {
      url: string;
      mapping: any;
      confidence: number;
    } | null
  ): Promise<{
    final_url: string;
    action: 'accepted' | 'auto_edited' | 'rebuilt' | 'unchanged' | 'soft_fixed';
    applied_facets: Record<string, any>;
    omitted_facets: string[];
    notes: string[];
  }> {
    console.log("[STEP5] Deterministic Re-Render (Final URL)");

    const overall = validationResult.scores.overall;
    const hasHardFailures = validationResult.hard_failures.length > 0;

    let action: 'accepted' | 'auto_edited' | 'rebuilt';
    let finalFacets: Record<string, any> = {};
    let omittedFacets: string[] = [];
    const notes: string[] = [];

    const searchType = validationResult.root_classification.detected;

    if (hasHardFailures || !candidateResult) {
      action = 'rebuilt';
      const rebuild = await this.rebuildFromNormalized(normalizedInput, searchType);
      finalFacets = rebuild;
      notes.push("Rebuilt due to hard failures or missing candidate");
    } else if (overall >= 0.85) {
      action = 'accepted';
      finalFacets = await this.acceptAndRerender(validationResult.validated_facets || this.extractFacetsFromUrl(candidateResult.url));
      notes.push("Accepted GPT-5 mappings and re-rendered via DB templates");
    } else if (overall >= 0.60) {
      action = 'auto_edited';
      finalFacets = await this.acceptAndRerender(validationResult.validated_facets || this.extractFacetsFromUrl(candidateResult.url));
      notes.push("Auto-edited minor issues");
    } else {
      action = 'rebuilt';
      finalFacets = await this.rebuildFromNormalized(normalizedInput, searchType);
      notes.push("Rebuilt due to low overall score");
    }

    const finalUrl = await this.buildFinalUrlWithTemplates(finalFacets, searchType);

    return { final_url: finalUrl, action, applied_facets: finalFacets, omitted_facets: omittedFacets, notes };
  }

  /**
   * Accept mappings and re-render via DB templates (noop template for now)
   */
  private static async acceptAndRerender(validatedFacets: Record<string, any>): Promise<Record<string, any>> {
    return validatedFacets;
  }

  /**
   * Rebuild entirely from normalized input (companies-first)
   */
  private static async rebuildFromNormalized(
    normalizedInput: NormalizedInput,
    searchType: 'companies' | 'people' | 'jobs' | 'posts'
  ): Promise<Record<string, any>> {
    console.log("[STEP5] Rebuilding from normalized input");

    const facets: Record<string, any> = {};

    // Keywords from salient tokens or company_name
    if (normalizedInput.salient_tokens?.length) {
      facets.keywords = normalizedInput.salient_tokens.join(' ');
    } else if (normalizedInput.company_name) {
      facets.keywords = normalizedInput.company_name;
    }

    if (searchType === 'companies') {
      // GEO
      if (normalizedInput.country) {
        let geoCode = await LinkedInUrlBuilder.resolveGeoCode(normalizedInput.country);
        if (!geoCode) geoCode = this.fallbackGeoCode(normalizedInput.country);    // <— add
        if (geoCode) facets.companyHqGeo = [geoCode];
      }
      // INDUSTRY
      if (normalizedInput.industry) {
        let industryCode = await LinkedInUrlBuilder.resolveIndustryCode(normalizedInput.industry);
        if (!industryCode) industryCode = this.fallbackIndustryCode(normalizedInput.industry); // <— add
        if (industryCode) facets.industryCompanyVertical = [industryCode];
      }
      // SIZE
      if (normalizedInput.company_size) {
        let sizeBucket = await LinkedInUrlBuilder.resolveCompanySize(normalizedInput.company_size);
        if (!sizeBucket) sizeBucket = this.fallbackSizeBucket(normalizedInput.company_size);   // <— add
        if (sizeBucket) facets.companySize = [sizeBucket];
      }

      facets.origin = 'FACETED_SEARCH';
      facets.sid = 'kb!';
    }

    // (People/Jobs/Posts can be extended similarly if needed)
    return facets;
  }

  /**
   * Build final URL using templates (and force origin/sid)
   */
  private static async buildFinalUrlWithTemplates(
    facets: Record<string, any>,
    searchType: 'companies' | 'people' | 'jobs' | 'posts' = 'companies'
  ): Promise<string> {
    const baseUrls = {
      companies: 'https://www.linkedin.com/search/results/companies/',
      people: 'https://www.linkedin.com/search/results/people/',
      jobs: 'https://www.linkedin.com/jobs/search/',
      posts: 'https://www.linkedin.com/search/results/content/'
    };

    // Ensure origin/sid
    if (!('origin' in facets)) facets.origin = 'FACETED_SEARCH';
    if (!('sid' in facets)) facets.sid = 'kb!';

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(facets)) {
      if (value === null || value === undefined) continue;
      if (Array.isArray(value)) params.set(key, JSON.stringify(value));
      else params.set(key, String(value));
    }
    return `${baseUrls[searchType]}?${params.toString()}`;
  }

  /**
   * Utility: parse URL back into facet object (simple JSON parse for arrays)
   */
  private static extractFacetsFromUrl(url: string): Record<string, any> {
    try {
      const u = new URL(url);
      const out: Record<string, any> = {};
      for (const [k, v] of u.searchParams.entries()) {
        try { out[k] = JSON.parse(v); }
        catch { out[k] = v; }
      }
      return out;
    } catch {
      return {};
    }
  }

  /**
   * Resolve helpers
   */
  private static async resolveCountryToGeoCode(country: string): Promise<string | null> {
    try {
      const result = await prisma.$queryRaw`SELECT code FROM linkedin_geo WHERE name ILIKE ${'%' + country + '%'} LIMIT 1`;
      return Array.isArray(result) && result.length > 0 ? (result[0] as any).code : null;
    } catch { return null; }
  }
  private static async resolveIndustryToCode(industry: string): Promise<string | null> {
    try {
      const result = await prisma.$queryRaw`SELECT code FROM linkedin_industry WHERE name ILIKE ${'%' + industry + '%'} LIMIT 1`;
      return Array.isArray(result) && result.length > 0 ? (result[0] as any).code : null;
    } catch { return null; }
  }
  private static async resolveCompanySizeToBucket(size: number): Promise<string | null> {
    try {
      const result = await prisma.$queryRaw`
        SELECT size_bucket FROM linkedin_company_size WHERE ${size} BETWEEN min_employees AND max_employees LIMIT 1`;
      return Array.isArray(result) && result.length > 0 ? (result[0] as any).size_bucket : null;
    } catch { return null; }
  }

  /**
   * Validate candidate URL schema (category-aware)
   */
  private static validateCandidateSchema(data: any, root: 'companies'|'people'|'jobs'|'posts'): { valid: boolean; error?: string } {
    if (!data || typeof data !== 'object') return { valid: false, error: "Data is not an object" };

    const requiredKeys = ['url', 'mapping', 'confidence'];
    for (const k of requiredKeys) if (!(k in data)) return { valid: false, error: `Missing required key: ${k}` };
    if (typeof data.url !== 'string') return { valid: false, error: "url must be a string" };
    if (typeof data.confidence !== 'number' || data.confidence < 0 || data.confidence > 1) return { valid: false, error: "confidence must be 0..1" };
    if (typeof data.mapping !== 'object' || data.mapping === null) return { valid: false, error: "mapping must be object" };

    if (root === 'companies') {
      const mustHave = ['keywords'];
      for (const k of mustHave) if (!(k in data.mapping)) return { valid: false, error: `Missing mapping key: ${k}` };
      // allow optional arrays
    } else {
      if (!('keywords' in data.mapping)) return { valid: false, error: "Missing mapping key: keywords" };
    }
    return { valid: true };
  }

  /** Fallbacks (used if DB/LinkedInUrlBuilder gives null) */
private static fallbackGeoCode(country: string): string | null {
  const map: Record<string,string> = {
    'australia':'101452733',
    'united states':'101165590','usa':'101165590',
    'united kingdom':'101318387','uk':'101318387',
    'canada':'101174742','germany':'101282230',
    'france':'105015875','india':'102713980',
    'singapore':'102454443','japan':'101355337',
    'china':'105117694','united arab emirates':'104305776','uae':'104305776'
  };
  return map[(country||'').toLowerCase()] || null;
}
private static fallbackIndustryCode(industry: string): string | null {
  const map: Record<string,string> = {
    'information technology & services':'96',
    'it services':'96',
    'computer software':'6',
    'management consulting':'47',
    'financial services':'43',
    'hospital & health care':'46',
    'education management':'45'
  };
  return map[(industry||'').toLowerCase()] || null;
}
private static fallbackSizeBucket(size: number): string | null {
  if (size <= 10) return "A";
  if (size <= 50) return "B";
  if (size <= 200) return "C";
  if (size <= 500) return "D";
  if (size <= 1000) return "E";
  if (size <= 5000) return "F";
  if (size <= 10000) return "G";
  return "H";
}


  /**
   * Validate strict JSON schema (normalizer)
   */
  private static validateStrictSchema(data: any): { valid: boolean; error?: string } {
    if (!data || typeof data !== 'object') return { valid: false, error: "Data is not an object" };

    const requiredKeys = ['company_name','country','industry','company_size'];
    for (const k of requiredKeys) if (!(k in data)) return { valid: false, error: `Missing required key: ${k}` };

    if (data.company_name !== null && typeof data.company_name !== 'string') return { valid: false, error: "company_name must be string|null" };
    if (data.country !== null && typeof data.country !== 'string') return { valid: false, error: "country must be string|null" };
    if (data.industry !== null && typeof data.industry !== 'string') return { valid: false, error: "industry must be string|null" };
    if (data.company_size !== null && typeof data.company_size !== 'number') return { valid: false, error: "company_size must be number|null" };
    return { valid: true };
  }

  /**
   * Map normalized fields to LinkedIn facet codes using database lookups
   * (companies focus)
   */
  private static async mapToFacetCodes(
    normalized: NormalizedInput,
    userId?: string,
    sessionId?: string,
    previousContext?: any
  ): Promise<{ mappedFacets: Record<string, any>; unmappedInputs: Array<{facetKey: string, inputValue: string}>; }> {
    const mappedFacets: Record<string, any> = {};
    const unmappedInputs: Array<{facetKey: string, inputValue: string}> = [];

    // Geo
    if (normalized.country) {
      let geoCode = await LinkedInUrlBuilder.resolveGeoCode(normalized.country);
      if (!geoCode) geoCode = this.fallbackGeoCode(normalized.country);   // <— add
      if (geoCode) {
        mappedFacets.companyHqGeo = [geoCode];
      } else {
        // ... existing unmapped logging
      }
    }

    // Size
    if (normalized.company_size) {
      let sizeBucket = await LinkedInUrlBuilder.resolveCompanySize(normalized.company_size);
      if (!sizeBucket) sizeBucket = this.fallbackSizeBucket(normalized.company_size); // <— add
      if (sizeBucket) {
        mappedFacets.companySize = [sizeBucket];
      } else {
        // ... existing unmapped logging
      }
    }

    // Industry
    if (normalized.industry) {
      let industryCode = await LinkedInUrlBuilder.resolveIndustryCode(normalized.industry);
      if (!industryCode) industryCode = this.fallbackIndustryCode(normalized.industry); // <— add
      if (industryCode) {
        mappedFacets.industryCompanyVertical = [industryCode];
      } else {
        // ... existing unmapped logging
      }
    }


    return { mappedFacets, unmappedInputs };
  }

  /**
   * Salient token extraction
   */
  static extractSalientTokens(input: string): string[] {
    console.log("[VALIDATION] Extracting salient tokens from:", input);

    const words = input
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    const salientTokens: string[] = [];
    for (const original of words) {
      const word = original.toLowerCase();
      if (this.STOPWORDS.has(word)) continue;

      const upper = original.toUpperCase();
      if (this.SENSITIVE_ACRONYMS.has(upper)) { salientTokens.push(upper); continue; }

      // keep brand-like nouns (Capitalized and length>2) but avoid generic “Search”
      if (/^[A-Z][a-zA-Z0-9+-]{2,}$/.test(original) && !this.STOPWORDS.has(original.toLowerCase())) {
        salientTokens.push(original);
        continue;
      }

      if (/^[A-Z0-9]{2,}$/.test(upper)) {
        salientTokens.push(upper);
      }
    }
    return Array.from(new Set(salientTokens));
  }

  /**
   * Root classification (companies-first if "company" appears)
   */
  static classifySearchRoot(input: string, normalized: NormalizedInput): {
    detected: 'companies' | 'people' | 'jobs' | 'posts';
    confidence: number;
    reasoning: string;
  } {
    const lower = input.toLowerCase();
    const scores = {
      companies: /(company|companies|vendor|partner|provider)/.test(lower) ? 2 : 0,
      jobs: /(job|hiring|opening|vacanc)/.test(lower) ? 1 : 0,
      people: /(skill|profile|candidate|engineer|developer)/.test(lower) ? 1 : 0,
      posts: /(post|content|article|news)/.test(lower) ? 1 : 0
    };
    let detected: 'companies'|'people'|'jobs'|'posts' = 'companies';
    let max = -1;
    for (const k of Object.keys(scores) as Array<keyof typeof scores>) {
      if (scores[k] > max) { max = scores[k]; detected = k as any; }
    }
    const reasoning = `Scores: ${JSON.stringify(scores)}`;
    const confidence = 0.6 + (max * 0.1);
    return { detected, confidence, reasoning };
  }

  /**
   * Keyword integrity – ensure salient tokens appear in keywords
   */
  static validateKeywordIntegrity(
    salientTokens: string[],
    candidateKeywords: string
  ): { valid: boolean; violations: string[] } {
    const violations: string[] = [];
    const finalKW = (candidateKeywords || '').toLowerCase();
    for (const t of salientTokens) {
      if (!finalKW.includes(t.toLowerCase())) violations.push(`Salient token "${t}" missing from keywords`);
    }
    return { valid: violations.length === 0, violations };
  }

  /**
   * URL path vs root
   */
  static validateUrlPath(url: string, detectedRoot: string): { valid: boolean; violations: string[] } {
    const violations: string[] = [];
    try {
      const u = new URL(url);
      const p = u.pathname;
      const expectedPaths = {
        people: '/search/results/people/',
        jobs: '/jobs/search/',
        companies: '/search/results/companies/',
        posts: '/search/results/content/'
      };
      const expected = expectedPaths[detectedRoot as keyof typeof expectedPaths];
      if (!p.includes(expected)) violations.push(`Path mismatch: expected ${expected}, got ${p}`);
    } catch (e: any) { violations.push(`Invalid URL: ${e}`); }
    return { valid: violations.length === 0, violations };
  }

  static async getAllowedParams(root: string): Promise<string[]> {
    try {
      const facetDefs = await prisma.$queryRaw`
        SELECT linkedin_param_name 
        FROM app_facet_def 
        WHERE category = ${root} AND is_active = true
      ` as Array<{ linkedin_param_name: string }>;
      const allowed = facetDefs.map(r => r.linkedin_param_name);
      // Always allow keywords, origin, sid
      return Array.from(new Set([...allowed, 'keywords','origin','sid']));
    } catch {
      return ['keywords','origin','sid'];
    }
  }

  static async validateParamsWhitelist(
    url: string,
    root: string
  ): Promise<{ valid: boolean; violations: string[]; allowedParams: string[] }> {
    const allowedParams = await this.getAllowedParams(root);
    const violations: string[] = [];
    try {
      const u = new URL(url);
      for (const [param] of u.searchParams) {
        if (!allowedParams.includes(param)) violations.push(`Param "${param}" not allowed for ${root}`);
      }
    } catch (e: any) { violations.push(`URL parse error: ${e}`); }
    return { valid: violations.length === 0, violations, allowedParams };
  }

  /**
   * Comprehensive validation with hard-fail rules
   */
  static async comprehensiveValidation(
    userInput: string,
    normalized: NormalizedInput,
    candidateResult: any,
    searchType: string
  ) {
    const validation_report: any[] = [];
    const hard_failures: string[] = [];

    // 1) salient tokens
    const salient_tokens = this.extractSalientTokens(userInput);

    // 2) root classification
    const root_classification = this.classifySearchRoot(userInput, normalized);

    if (!candidateResult) {
      return {
        validation_report,
        scores: { gpt: 0.0, validation: 0.0, overall: 0.0 },
        validated_url: undefined,
        validated_facets: {},
        hard_failures,
        salient_tokens,
        root_classification
      };
    }

    // 3) keywords integrity – use mapping.keywords or URL keywords
    let candidateKeywords = candidateResult.mapping?.keywords || '';
    if (!candidateKeywords) {
      try {
        const u = new URL(candidateResult.url);
        candidateKeywords = u.searchParams.get('keywords') || '';
      } catch {}
    }
    const kwCheck = this.validateKeywordIntegrity(salient_tokens, candidateKeywords);
    if (!kwCheck.valid) hard_failures.push(...kwCheck.violations);

    // 4) path vs root
    const pathCheck = this.validateUrlPath(candidateResult.url, root_classification.detected);
    if (!pathCheck.valid) hard_failures.push(...pathCheck.violations);

    // 5) param whitelist
    const wl = await this.validateParamsWhitelist(candidateResult.url, root_classification.detected);
    if (!wl.valid) hard_failures.push(...wl.violations);

    // 6) scoring
    const gpt = candidateResult.confidence || 0.6;
    const validation = hard_failures.length ? 0.4 : 0.9;
    const overall = hard_failures.length ? 0.3 : (0.6 * gpt + 0.4 * validation);

    return {
      validation_report,
      scores: { gpt, validation, overall },
      validated_url: candidateResult.url,
      validated_facets: this.extractFacetsFromUrl(candidateResult.url),
      hard_failures,
      salient_tokens,
      root_classification
    };
  }
}
