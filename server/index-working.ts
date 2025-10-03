import express from "express";
import cors from "cors";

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

// Enhanced assistant endpoint with smart parsing
app.post("/api/assistant/json-strict", (req, res) => {
  const { text } = req.body || {};
  
  if (!text) {
    return res.status(400).json({
      ok: false,
      error: "No input provided"
    });
  }
  
  console.log(`[API] Processing request: "${text}"`);
  
  // Simple parsing logic - prioritize acronyms and known company names
  const acronymMatch = text.match(/\b[A-Z]{2,}\b/);
  const companyMatch = text.match(/\b[A-Z][a-z]+\b/);
  
  // Prioritize acronyms (like SAP, IBM, AWS) over regular words
  const companyName = acronymMatch ? acronymMatch[0] : (companyMatch ? companyMatch[0] : 'company');
  
  const locationMatch = text.match(/\b(Australia|USA|United States|India|UK|United Kingdom|Canada|Germany|France|Japan|China|Brazil|Mexico|Spain|Italy|Netherlands|Singapore|UAE|South Africa|New Zealand)\b/i);
  const location = locationMatch ? locationMatch[1] : null;
  
  const industryMatch = text.match(/\b(IT Services|Technology|Software|Healthcare|Finance|Banking|Manufacturing|Retail|Education|Consulting|Marketing|Engineering|Media|Entertainment|Travel|Hospitality|Real Estate|Construction|Automotive|Aerospace|Pharmaceutical|Energy|Oil|Gas|Telecommunications|Insurance|Legal|Government|Startup|E-commerce|Digital|Mobile|Cloud|AI|Machine Learning|Data Science|Analytics|Cybersecurity|Blockchain)\b/i);
  const industry = industryMatch ? industryMatch[1] : null;
  
  const sizeMatch = text.match(/\b(\d+)\s*(?:people|employees|staff|workers)?\b/i);
  const companySize = sizeMatch ? parseInt(sizeMatch[1]) : null;
  
  console.log(`[PARSER] Extracted:`, {
    companyName,
    location,
    industry,
    companySize
  });
  
  // Build LinkedIn URL with facets
  const baseUrl = "https://www.linkedin.com/search/results/companies/";
  const params = new URLSearchParams();
  
  // Add keywords
  params.append('keywords', companyName);
  
  // Add location facet
  if (location) {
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
    
    const geoCode = geoMap[location.toLowerCase()];
    if (geoCode) {
      params.append('facetGeoRegion', `["${geoCode}"]`);
    }
  }
  
  // Add industry facet
  if (industry) {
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
      'startup': '96',
      'e-commerce': '96',
      'digital': '96',
      'mobile': '96',
      'cloud': '96',
      'ai': '96',
      'machine learning': '96',
      'data science': '96',
      'analytics': '96',
      'cybersecurity': '96',
      'blockchain': '96'
    };
    
    const industryCode = industryMap[industry.toLowerCase()];
    if (industryCode) {
      params.append('facetIndustry', `["${industryCode}"]`);
    }
  }
  
  // Add company size facet
  if (companySize) {
    let sizeBucket = '';
    if (companySize <= 10) sizeBucket = 'A';
    else if (companySize <= 50) sizeBucket = 'B';
    else if (companySize <= 200) sizeBucket = 'C';
    else if (companySize <= 500) sizeBucket = 'D';
    else if (companySize <= 1000) sizeBucket = 'E';
    else if (companySize <= 5000) sizeBucket = 'F';
    else if (companySize <= 10000) sizeBucket = 'G';
    else sizeBucket = 'H';
    
    params.append('facetCompanySize', `["${sizeBucket}"]`);
  }
  
  const finalUrl = `${baseUrl}?${params.toString()}`;
  console.log(`[BUILDER] Final URL: ${finalUrl}`);
  
  // Prepare applied facets for response
  const appliedFacets: Record<string, any> = {};
  if (location) appliedFacets.location = location;
  if (industry) appliedFacets.industry = industry;
  if (companySize) appliedFacets.companySize = companySize;
  
  res.json({
    ok: true,
    url: finalUrl,
    final_url: finalUrl,
    keywords: companyName,
    validator_action: "parsed",
    applied_facets: appliedFacets,
    omitted_facets: [],
    notes: [
      `Extracted: ${companyName}`,
      location ? `Location: ${location}` : null,
      industry ? `Industry: ${industry}` : null,
      companySize ? `Size: ${companySize} people` : null
    ].filter(Boolean),
    request_id: "parser-" + Date.now(),
    processing_time_ms: 50
  });
});

// 404 handler
app.use("/api", (req, res) => {
  res.status(404).json({ 
    ok: false, 
    error: `No such route: ${req.method} ${req.originalUrl}` 
  });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.log(`[server] Enhanced parser server listening on ${port}`);
});
