# Minimal Validator Documentation

## Overview

The Minimal Validator is a lightweight validation layer that ensures LinkedIn URLs are correct while maintaining the AI-first user experience. It only intervenes when necessary, otherwise returns the original URL unchanged.

## Contract

**Inputs:**
- `user_text`: Raw user input
- `candidate_url`: GPT-generated URL (optional, can be null)
- `normalized`: Normalized JSON from preprocessing
- `root`: Detected search type (if available)

**Outputs:**
- `final_url`: The validated/processed URL
- `action`: 'unchanged' | 'soft_fixed' | 'rebuilt'
- `issues`: Array of validation issues found
- `root_decision`: The root type used

## Three Hard Rules (Force Rebuild)

1. **Root Match**: URL path must match user intent
   - If user says "skills" but URL points to companies, rebuild to people
   - Expected paths: `/search/results/people/`, `/jobs/search/`, `/search/results/companies/`, `/search/results/content/`

2. **Keyword Integrity**: Salient tokens must be preserved
   - Sensitive acronyms (SAP, IBM, AWS, etc.) must appear in keywords
   - Proper nouns and brand names must be preserved
   - No entity swaps allowed

3. **Needs-Code Mapping**: Required facets must have valid codes
   - Country → geo_id mapping
   - Industry → industry_code mapping
   - Company size → bucket mapping
   - If mapping fails and facet is required, rebuild

## Three Outcomes

1. **unchanged**: URL already valid; return as-is
2. **soft_fixed**: Small fixes (strip unknown params, map labels→codes, normalize arrays)
3. **rebuilt**: Rebuild minimal URL from normalized + templates

## Utilities

### Root Classifier
Decides search type from user text using keyword matching:
- **people**: skills, profiles, candidates, developers, engineers, people, talent, professionals
- **jobs**: jobs, hiring, openings, vacancies, positions, careers, employment
- **companies**: company, companies, vendor, partner, provider, firm, organization
- **posts**: posts, content, articles, updates, news

### Salient Token Extractor
Captures important tokens that must be preserved:
- Sensitive acronyms (SAP, IBM, AWS, etc.)
- Proper nouns (capitalized words)
- Acronym-like tokens (2+ chars, all caps/numbers)

## Configuration

Environment variables in `.env`:
- `MIN_VALIDATOR_ENABLED=true`: Enable/disable validator
- `STRICT_ROOT_FIX=true`: Force rebuild on root mismatch
- `STRICT_KEYWORD_INTEGRITY=true`: Force rebuild on missing salient tokens

## Database Dependencies

Requires `app_facet_def` table with:
- `category`: 'companies' | 'people' | 'jobs' | 'posts'
- `linkedin_param_name`: Parameter name for LinkedIn API
- `linkedin_param_template`: Template for rendering values
- `needs_code`: Boolean indicating if value must be a code/URN

## Integration Points

1. **After GPT candidate generation**: Validate candidate URL
2. **Before final response**: Apply validation results
3. **Logging**: Record validator action and issues for monitoring

## Touch-Only-When-Needed Rule

The validator only modifies URLs when:
- Hard rules are violated (force rebuild)
- Soft issues can be fixed (soft_fixed)
- Otherwise returns original URL unchanged

This ensures the AI experience remains primary while adding essential safeguards.
