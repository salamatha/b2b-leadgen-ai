# Validator Test Plan

## Test Cases

### A. Companies Search (SAP Example)
**Input:** "Search SAP company in Australia and IT Services related company around size of 100 people"

**Expected:**
- `root`: companies
- `keywords`: contain "SAP"
- `facetGeoRegion`: AU mapped to geo code
- `facetIndustry`: IT Services → canonical industry
- `facetCompanySize`: 100 → bucket 51–200
- `outcome`: soft_fixed or rebuilt (minimal) depending on candidate quality

**Test Command:**
```bash
curl -X POST http://localhost:4000/api/assistant/json-strict \
  -H "Content-Type: application/json" \
  -d '{"text": "Search SAP company in Australia and IT Services related company around size of 100 people"}'
```

### B. People Search (Skills)
**Input:** "SAP skills in Australia"

**Expected:**
- `root`: people
- `keywords`: include "SAP"
- `geo`: facet allowed for people
- `outcome`: rebuilt to people search (no company facets)

**Test Command:**
```bash
curl -X POST http://localhost:4000/api/assistant/json-strict \
  -H "Content-Type: application/json" \
  -d '{"text": "SAP skills in Australia"}'
```

### C. Perfect Candidate
**Input:** Provide a clean candidate URL

**Expected:**
- `outcome`: unchanged
- `action`: unchanged
- `issues`: []

### D. Wrong Root
**Input:** Candidate URL points to companies but user says "skills"

**Expected:**
- `outcome`: rebuilt to people
- `action`: rebuilt
- `issues`: ["URL path does not match expected path for people search"]

### E. Unmappable Code
**Input:** Industry label where mapping fails

**Expected:**
- `outcome`: rebuilt (or facet omitted if non-critical)
- `action`: rebuilt
- `issues`: ["Could not resolve industry: [label]"]

## Manual Test Scripts

### PowerShell Test Script
```powershell
# Test A: Companies
$body = @{ text = 'Search SAP company in Australia and IT Services related company around size of 100 people' } | ConvertTo-Json -Compress
Invoke-RestMethod -Uri 'http://localhost:4000/api/assistant/json-strict' -Method Post -ContentType 'application/json' -Body $body

# Test B: People
$body = @{ text = 'SAP skills in Australia' } | ConvertTo-Json -Compress
Invoke-RestMethod -Uri 'http://localhost:4000/api/assistant/json-strict' -Method Post -ContentType 'application/json' -Body $body

# Test C: Jobs
$body = @{ text = 'Python developer jobs in Berlin' } | ConvertTo-Json -Compress
Invoke-RestMethod -Uri 'http://localhost:4000/api/assistant/json-strict' -Method Post -ContentType 'application/json' -Body $body
```

## Expected Validator Behavior

1. **Most requests**: `action: unchanged` (validator stays quiet)
2. **Root mismatches**: `action: rebuilt` with correct path
3. **Missing salient tokens**: `action: rebuilt` preserving keywords
4. **Invalid parameters**: `action: soft_fixed` removing bad params
5. **Unmappable facets**: `action: rebuilt` with minimal valid URL

## Success Criteria

- ✅ Validator action logged in responses
- ✅ Root classification working correctly
- ✅ Salient token preservation (SAP, IBM, etc.)
- ✅ URL path matches detected root
- ✅ Minimal intervention (most requests unchanged)
- ✅ Hard failures trigger rebuilds
- ✅ Soft issues trigger fixes
