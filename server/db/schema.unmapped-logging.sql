-- Unmapped facet input logging table
-- Used to track inputs that couldn't be resolved to facet codes
-- so we can incrementally add new aliases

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
