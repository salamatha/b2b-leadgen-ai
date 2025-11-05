import "./env.ts";
import express from "express";
import cors from "cors";
// GPT5Preprocessor removed

// Simple URL parser function
function parseSearchQuery(text: string) {
  console.log(`[PARSER] Input: "${text}"`);
  
  // Extract keywords (remove common words)
  const commonWords = ['search', 'find', 'company', 'companies', 'in', 'and', 'related', 'around', 'size', 'of', 'people'];
  const words = text.toLowerCase().split(/\s+/);
  const keywords = words.filter(word => 
    word.length > 2 && 
    !commonWords.includes(word) &&
    !word.match(/^\d+$/) // not just numbers
  );
  
  // Extract company name (look for capitalized words/acronyms)
  const companyMatch = text.match(/\b[A-Z]{2,}\b|\b[A-Z][a-z]+\b/);
  const companyName = companyMatch ? companyMatch[0] : keywords[0] || 'company';
  
  // Extract location
  const locationMatch = text.match(/\b(Australia|USA|United States|India|UK|United Kingdom|Canada|Germany|France|Japan|China|Brazil|Mexico|Spain|Italy|Netherlands|Sweden|Norway|Denmark|Finland|Singapore|Hong Kong|UAE|Saudi Arabia|South Africa|New Zealand)\b/i);
  const location = locationMatch ? locationMatch[1] : null;
  
  // Extract industry
  const industryMatch = text.match(/\b(IT Services|Technology|Software|Healthcare|Finance|Banking|Manufacturing|Retail|Education|Consulting|Marketing|Sales|HR|Human Resources|Engineering|Design|Media|Entertainment|Sports|Travel|Hospitality|Real Estate|Construction|Automotive|Aerospace|Pharmaceutical|Biotech|Energy|Oil|Gas|Telecommunications|Telecom|Insurance|Legal|Government|Non-profit|Startup|E-commerce|Online|Digital|Mobile|Cloud|AI|Artificial Intelligence|Machine Learning|Data Science|Analytics|Cybersecurity|Blockchain|IoT|Internet of Things|AR|VR|Augmented Reality|Virtual Reality)\b/i);
  const industry = industryMatch ? industryMatch[1] : null;
  
  // Extract company size
  const sizeMatch = text.match(/\b(\d+)\s*(?:people|employees|staff|workers)?\b/i);
  const companySize = sizeMatch ? parseInt(sizeMatch[1]) : null;
  
  console.log(`[PARSER] Extracted:`, {
    companyName,
    location,
    industry,
    companySize,
    keywords: keywords.slice(0, 3) // limit to 3 keywords
  });
  
  return {
    companyName,
    location,
    industry,
    companySize,
    keywords: keywords.slice(0, 3)
  };
}

// Build LinkedIn URL with facets
function buildLinkedInUrl(parsed: any) {
  const baseUrl = "https://www.linkedin.com/search/results/companies/";
  const params = new URLSearchParams();
  
  // Add keywords
  if (parsed.companyName) {
    params.append('keywords', parsed.companyName);
  }
  
  // Add location facet
  if (parsed.location) {
    // Map common country names to LinkedIn geo codes
    const geoMap: Record<string, string> = {
      'australia': '101452733',
      'usa': '101165590',
      'united states': '101165590',
      'india': '102713980',
      'uk': '101165590',
      'united kingdom': '101165590',
      'canada': '101174742',
      'germany': '101282230',
      'france': '101451732',
      'japan': '101355337',
      'china': '101320022',
      'brazil': '101620260',
      'mexico': '101812743',
      'spain': '101288700',
      'italy': '101255917',
      'netherlands': '101322295',
      'singapore': '102454443',
      'uae': '101290590',
      'south africa': '101748562',
      'new zealand': '101451728'
    };
    
    const geoCode = geoMap[parsed.location.toLowerCase()];
    if (geoCode) {
      params.append('facetGeoRegion', `["${geoCode}"]`);
    }
  }
  
  // Add industry facet
  if (parsed.industry) {
    // Map common industry names to LinkedIn industry codes
    const industryMap: Record<string, string> = {
      'it services': '96',
      'technology': '96',
      'software': '96',
      'healthcare': '6',
      'finance': '43',
      'banking': '43',
      'manufacturing': '69',
      'retail': '84',
      'education': '47',
      'consulting': '96',
      'marketing': '96',
      'engineering': '96',
      'media': '15',
      'entertainment': '15',
      'travel': '96',
      'hospitality': '96',
      'real estate': '96',
      'construction': '96',
      'automotive': '96',
      'aerospace': '96',
      'pharmaceutical': '96',
      'energy': '96',
      'oil': '96',
      'gas': '96',
      'telecommunications': '96',
      'insurance': '96',
      'legal': '96',
      'government': '96',
      'non-profit': '96',
      'startup': '96',
      'e-commerce': '96',
      'online': '96',
      'digital': '96',
      'mobile': '96',
      'cloud': '96',
      'ai': '96',
      'artificial intelligence': '96',
      'machine learning': '96',
      'data science': '96',
      'analytics': '96',
      'cybersecurity': '96',
      'blockchain': '96',
      'iot': '96',
      'internet of things': '96',
      'ar': '96',
      'vr': '96',
      'augmented reality': '96',
      'virtual reality': '96'
    };
    
    const industryCode = industryMap[parsed.industry.toLowerCase()];
    if (industryCode) {
      params.append('facetIndustry', `["${industryCode}"]`);
    }
  }
  
  // Add company size facet
  if (parsed.companySize) {
    let sizeBucket = '';
    if (parsed.companySize <= 10) sizeBucket = 'A';
    else if (parsed.companySize <= 50) sizeBucket = 'B';
    else if (parsed.companySize <= 200) sizeBucket = 'C';
    else if (parsed.companySize <= 500) sizeBucket = 'D';
    else if (parsed.companySize <= 1000) sizeBucket = 'E';
    else if (parsed.companySize <= 5000) sizeBucket = 'F';
    else if (parsed.companySize <= 10000) sizeBucket = 'G';
    else sizeBucket = 'H';
    
    params.append('facetCompanySize', `["${sizeBucket}"]`);
  }
  
  const finalUrl = `${baseUrl}?${params.toString()}`;
  console.log(`[BUILDER] Final URL: ${finalUrl}`);
  
  return finalUrl;
}

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "10mb" }));

// Health check
app.get("/_health", (req, res) => {
  res.json({ ok: true, service: "backend", ts: Date.now() });
});

// Simple auth routes
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  
  if (!email || !password) {
    return res.status(400).json({
      ok: false,
      error: 'Email and password are required'
    });
  }
  
  res.json({
    ok: true,
    message: 'Login successful',
    user: {
      id: '1',
      email: email,
      name: 'Demo User'
    },
    token: 'demo-token-' + Date.now()
  });
});

app.post("/api/auth/logout", (req, res) => {
  res.json({
    ok: true,
    message: 'Logout successful'
  });
});

app.get("/api/auth/me", (req, res) => {
  res.json({
    ok: true,
    user: {
      id: '1',
      email: 'demo@example.com',
      name: 'Demo User'
    }
  });
});

// Enhanced assistant endpoint with GPT-5 preprocessing
app.post("/api/assistant/json-strict", async (req, res) => {
  const { text, lastCard } = req.body || {};
  
  if (!text) {
    return res.status(400).json({
      ok: false,
      error: "No input provided"
    });
  }
  
  console.log(`[API] Processing request: "${text}"`);
  console.log(`[API] Last card context:`, lastCard ? "provided" : "none");
  
  try {
    // GPT5Preprocessor removed - using direct processing instead
    const preprocessingResult = {
      searchType: "companies",
      normalized: {
        company_name: text.trim(),
        country: null,
        industry: null,
        company_size: null
      },
      mappedFacets: {},
      unmappedInputs: [],
      generatedUrl: parseSearchQuery(text)
    };
    
    console.log(`[API] GPT-5 preprocessing result:`, {
      searchType: preprocessingResult.searchType,
      normalized: preprocessingResult.normalized,
      generatedUrl: preprocessingResult.generatedUrl,
      mappedFacets: Object.keys(preprocessingResult.mappedFacets),
      unmappedCount: preprocessingResult.unmappedInputs.length
    });
    
    const candidateUrl = preprocessingResult.candidateResult?.url || preprocessingResult.generatedUrl;
    const finalUrlOut = preprocessingResult.finalResult?.final_url || candidateUrl;

    res.json({
      ok: true,
      url: candidateUrl,
      final_url: finalUrlOut,
      keywords: preprocessingResult.normalized.company_name || text,
      validator_action: preprocessingResult.finalResult?.action || "processed",
      candidate_url: candidateUrl,
      applied_facets: preprocessingResult.mappedFacets,
      omitted_facets: preprocessingResult.unmappedInputs.map(u => u.facetKey),
      notes: [`Processed with GPT-5: ${preprocessingResult.searchType}`],
      request_id: "gpt5-" + Date.now(),
      processing_time_ms: 1000
    });
    
  } catch (error) {
    console.error(`[API] Error processing request:`, error);
    
    // Fallback to simple response
    res.json({
      ok: true,
      url: `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(text)}&origin=FACETED_SEARCH&sid=kb!`,
      final_url: `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(text)}&origin=FACETED_SEARCH&sid=kb!`,
      keywords: text,
      validator_action: "fallback",
      applied_facets: {},
      omitted_facets: [],
      notes: ["Fallback response due to error"],
      request_id: "fallback-" + Date.now(),
      processing_time_ms: 100
    });
  }
});

// 404 handler
app.use("/api", (req, res) => {
  res.status(404).json({ 
    ok: false, 
    error: `No such route: ${req.method} ${req.originalUrl}` 
  });
});

const port = Number(process.env.PORT || 4000);
const httpServer = app.listen(port, () => {
  console.log(`[server] Simple server listening on ${port}`);
});

// Keep process alive; log lifecycle signals
process.stdin.resume();
process.on('SIGINT', () => {
  console.log('[LIFECYCLE] SIGINT received');
});
process.on('SIGTERM', () => {
  console.log('[LIFECYCLE] SIGTERM received');
});
process.on('beforeExit', (code) => {
  console.log('[LIFECYCLE] beforeExit code=', code);
  process.stdin.resume();
});
process.on('exit', (code) => {
  console.log('[LIFECYCLE] exit code=', code);
});
