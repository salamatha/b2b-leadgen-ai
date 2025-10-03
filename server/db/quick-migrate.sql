-- Quick migration script to create missing tables and add basic data
-- Run this in your database GUI

-- Create unmapped logging table
CREATE TABLE IF NOT EXISTS facet_unmapped_log (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL,
  category TEXT,
  facet_key TEXT NOT NULL,
  input_value TEXT NOT NULL,
  user_id TEXT,
  session_id TEXT,
  context JSONB
);

CREATE INDEX IF NOT EXISTS idx_unmapped_facet_key ON facet_unmapped_log(facet_key);
CREATE INDEX IF NOT EXISTS idx_unmapped_created_at ON facet_unmapped_log(created_at DESC);

-- Add some basic geo data if missing (check existing data first)
INSERT INTO linkedin_geo(code, name, kind, parent_code)
SELECT * FROM (VALUES 
  ('101285590', 'Australia', 'country', NULL),
  ('102713980', 'India', 'country', NULL),
  ('105117694', 'United Arab Emirates', 'country', NULL),
  ('101165590', 'United States', 'country', NULL),
  ('101165590', 'United Kingdom', 'country', NULL)
) AS v(code, name, kind, parent_code)
WHERE NOT EXISTS (SELECT 1 FROM linkedin_geo WHERE name = v.name)
ON CONFLICT (code) DO NOTHING;

-- Add common geo aliases
INSERT INTO linkedin_geo_alias(alias, geo_code)
VALUES 
  ('Aussie', '101285590'),
  ('AU', '101285590'),
  ('IN', '102713980'),
  ('UAE', '105117694'),
  ('US', '101165590'),
  ('USA', '101165590'),
  ('UK', '101165590')
ON CONFLICT (alias) DO NOTHING;

-- Ensure app facet definitions exist
INSERT INTO app_facet_def(category, facet_key, label, type, is_static, priority)
VALUES
  ('companies', 'companyHqGeo', 'Headquarters Location', 'multi', true, 10),
  ('companies', 'companySize', 'Company Size', 'multi', true, 30)
ON CONFLICT (category, facet_key) DO NOTHING;

-- Populate company size options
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

-- Populate geo options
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

SELECT 'Migration completed successfully!' as status;
