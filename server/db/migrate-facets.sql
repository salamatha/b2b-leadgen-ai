-- Migration script to populate centralized facet tables from existing LinkedIn data
-- Run this in your database GUI to migrate existing facet values

-- Step 1: Create unmapped logging table
CREATE TABLE IF NOT EXISTS facet_unmapped_log (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL,                 -- 'preprocess' | 'compose' | 'url_generation' | etc
  category TEXT,                        -- 'companies' | 'people' | 'jobs' | 'posts'
  facet_key TEXT NOT NULL,              -- 'companyHqGeo' | 'industryCompanyVertical' | 'companySize' | etc
  input_value TEXT NOT NULL,            -- raw string (e.g., 'Aussie' or 'IT Services')
  user_id TEXT,
  session_id TEXT,
  context JSONB                         -- optional: normalized JSON from GPT-5 or other context
);

CREATE INDEX IF NOT EXISTS idx_unmapped_facet_key ON facet_unmapped_log(facet_key);
CREATE INDEX IF NOT EXISTS idx_unmapped_created_at ON facet_unmapped_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unmapped_source ON facet_unmapped_log(source);
CREATE INDEX IF NOT EXISTS idx_unmapped_category ON facet_unmapped_log(category);

-- Step 2: Migrate LinkedInGeo data to linkedin_geo and linkedin_geo_alias
-- (Adjust column names based on your actual LinkedInGeo table structure)
INSERT INTO linkedin_geo(code, name, kind, parent_code)
SELECT 
  geo_id::text as code,
  name,
  CASE 
    WHEN name IN ('Australia', 'India', 'United Arab Emirates', 'United States', 'United Kingdom', 'Canada', 'Germany', 'France', 'Japan', 'Singapore') THEN 'country'
    ELSE 'other'
  END as kind,
  parent_geo_id::text as parent_code
FROM "LinkedInGeo"
WHERE geo_id IS NOT NULL AND name IS NOT NULL
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  kind = EXCLUDED.kind,
  parent_code = EXCLUDED.parent_code;

-- Step 3: Add common country aliases
INSERT INTO linkedin_geo_alias(alias, geo_code)
VALUES 
  ('Aussie', (SELECT code FROM linkedin_geo WHERE name = 'Australia' LIMIT 1)),
  ('AU', (SELECT code FROM linkedin_geo WHERE name = 'Australia' LIMIT 1)),
  ('IN', (SELECT code FROM linkedin_geo WHERE name = 'India' LIMIT 1)),
  ('UAE', (SELECT code FROM linkedin_geo WHERE name = 'United Arab Emirates' LIMIT 1)),
  ('US', (SELECT code FROM linkedin_geo WHERE name = 'United States' LIMIT 1)),
  ('USA', (SELECT code FROM linkedin_geo WHERE name = 'United States' LIMIT 1)),
  ('UK', (SELECT code FROM linkedin_geo WHERE name = 'United Kingdom' LIMIT 1)),
  ('CA', (SELECT code FROM linkedin_geo WHERE name = 'Canada' LIMIT 1)),
  ('DE', (SELECT code FROM linkedin_geo WHERE name = 'Germany' LIMIT 1)),
  ('FR', (SELECT code FROM linkedin_geo WHERE name = 'France' LIMIT 1)),
  ('JP', (SELECT code FROM linkedin_geo WHERE name = 'Japan' LIMIT 1)),
  ('SG', (SELECT code FROM linkedin_geo WHERE name = 'Singapore' LIMIT 1))
ON CONFLICT (alias) DO NOTHING;

-- Step 4: Migrate industry data (if you have LinkedInIndustry table)
-- Uncomment and adjust if you have industry data to migrate:
/*
INSERT INTO linkedin_industry(code, name, source_label)
SELECT 
  industry_id::text as code,
  name,
  official_name as source_label
FROM "LinkedInIndustry"
WHERE industry_id IS NOT NULL AND name IS NOT NULL
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  source_label = EXCLUDED.source_label;

-- Add common industry aliases
INSERT INTO linkedin_industry_alias(alias, industry_code)
VALUES 
  ('IT Services', (SELECT code FROM linkedin_industry WHERE name ILIKE '%information technology%' LIMIT 1)),
  ('Software', (SELECT code FROM linkedin_industry WHERE name ILIKE '%software%' LIMIT 1)),
  ('Tech', (SELECT code FROM linkedin_industry WHERE name ILIKE '%technology%' LIMIT 1)),
  ('Fintech', (SELECT code FROM linkedin_industry WHERE name ILIKE '%financial technology%' LIMIT 1)),
  ('Healthcare', (SELECT code FROM linkedin_industry WHERE name ILIKE '%health%' LIMIT 1)),
  ('Education', (SELECT code FROM linkedin_industry WHERE name ILIKE '%education%' LIMIT 1))
ON CONFLICT (alias) DO NOTHING;
*/

-- Step 5: Ensure app facet definitions exist
INSERT INTO app_facet_def(category, facet_key, label, type, is_static, priority)
VALUES
  ('companies', 'companyHqGeo', 'Headquarters Location', 'multi', true, 10),
  ('companies', 'industryCompanyVertical', 'Industry', 'multi', true, 20),
  ('companies', 'companySize', 'Company Size', 'multi', true, 30),
  ('people', 'title', 'Job Title', 'multi', true, 10),
  ('people', 'geoUrn', 'Location', 'multi', true, 20),
  ('people', 'network', 'Network', 'single', true, 30),
  ('jobs', 'f_E', 'Experience Level', 'multi', true, 10),
  ('jobs', 'f_WRA', 'Work Arrangement', 'multi', true, 20),
  ('jobs', 'f_I', 'Industry', 'multi', true, 30),
  ('jobs', 'f_TPR', 'Time Posted', 'single', true, 40)
ON CONFLICT (category, facet_key) DO NOTHING;

-- Step 6: Populate company size options from linkedin_company_size
INSERT INTO app_facet_option(facet_id, code, display_name, sort_order)
SELECT 
  d.id as facet_id,
  s.bucket as code,
  s.label as display_name,
  CASE s.bucket 
    WHEN 'A' THEN 10 
    WHEN 'B' THEN 20 
    WHEN 'C' THEN 30 
    WHEN 'D' THEN 40 
    WHEN 'E' THEN 50 
    WHEN 'F' THEN 60 
    WHEN 'G' THEN 70 
    WHEN 'H' THEN 80 
    ELSE 90 
  END as sort_order
FROM app_facet_def d
JOIN linkedin_company_size s ON d.category = 'companies' AND d.facet_key = 'companySize'
ON CONFLICT (facet_id, code) DO UPDATE SET 
  display_name = EXCLUDED.display_name, 
  is_active = true;

-- Step 7: Populate geo options for companies
INSERT INTO app_facet_option(facet_id, code, display_name, sort_order)
SELECT 
  d.id as facet_id,
  g.code,
  g.name as display_name,
  100 as sort_order
FROM app_facet_def d
JOIN linkedin_geo g ON d.category = 'companies' AND d.facet_key = 'companyHqGeo'
WHERE g.kind = 'country'
ON CONFLICT (facet_id, code) DO UPDATE SET 
  display_name = EXCLUDED.display_name, 
  is_active = true;

-- Step 8: Add common geo aliases to app_facet_option_alias
INSERT INTO app_facet_option_alias(option_id, alias)
SELECT 
  o.id as option_id,
  ga.alias
FROM app_facet_option o
JOIN app_facet_def d ON d.id = o.facet_id
JOIN linkedin_geo_alias ga ON ga.geo_code = o.code
WHERE d.category = 'companies' AND d.facet_key = 'companyHqGeo'
ON CONFLICT (option_id, alias) DO NOTHING;

-- Step 9: Populate network options for people
INSERT INTO app_facet_option(facet_id, code, display_name, sort_order)
SELECT 
  d.id as facet_id,
  n.code,
  n.label as display_name,
  CASE n.code 
    WHEN 'F' THEN 10 
    WHEN 'S' THEN 20 
    WHEN 'O' THEN 30 
    ELSE 40 
  END as sort_order
FROM app_facet_def d
JOIN linkedin_network n ON d.category = 'people' AND d.facet_key = 'network'
ON CONFLICT (facet_id, code) DO UPDATE SET 
  display_name = EXCLUDED.display_name, 
  is_active = true;

-- Step 10: Add common network aliases
INSERT INTO app_facet_option_alias(option_id, alias)
SELECT 
  o.id as option_id,
  CASE o.code
    WHEN 'F' THEN 'first connections'
    WHEN 'S' THEN 'second connections'
    WHEN 'O' THEN 'third connections'
  END as alias
FROM app_facet_option o
JOIN app_facet_def d ON d.id = o.facet_id
WHERE d.category = 'people' AND d.facet_key = 'network'
ON CONFLICT (option_id, alias) DO NOTHING;

-- Step 11: Verify migration results
SELECT 'Migration completed. Summary:' as status;

SELECT 'LinkedIn Geo Records:' as table_name, COUNT(*) as count FROM linkedin_geo
UNION ALL
SELECT 'LinkedIn Geo Aliases:', COUNT(*) FROM linkedin_geo_alias
UNION ALL
SELECT 'App Facet Definitions:', COUNT(*) FROM app_facet_def
UNION ALL
SELECT 'App Facet Options:', COUNT(*) FROM app_facet_option
UNION ALL
SELECT 'App Facet Option Aliases:', COUNT(*) FROM app_facet_option_alias
UNION ALL
SELECT 'Unmapped Log Table:', COUNT(*) FROM facet_unmapped_log;
