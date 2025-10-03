-- Minimal migration script - just create the missing table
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

-- Populate geo options (only if they don't exist)
INSERT INTO app_facet_option(facet_id, code, display_name, sort_order)
SELECT 
  d.id as facet_id,
  g.code,
  g.name as display_name,
  100 as sort_order
FROM app_facet_def d
JOIN linkedin_geo g ON d.category = 'companies' AND d.facet_key = 'companyHqGeo'
WHERE g.kind = 'country'
AND NOT EXISTS (
  SELECT 1 FROM app_facet_option o 
  WHERE o.facet_id = d.id AND o.code = g.code
)
ON CONFLICT (facet_id, code) DO UPDATE SET 
  display_name = EXCLUDED.display_name, 
  is_active = true;

SELECT 'Migration completed successfully!' as status;
