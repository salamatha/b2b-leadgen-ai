-- Create LinkedInFacet table
CREATE TABLE IF NOT EXISTS "LinkedInFacet" (
    id SERIAL PRIMARY KEY,
    kind VARCHAR(50) NOT NULL,
    code VARCHAR(255) NOT NULL,
    name VARCHAR(500) NOT NULL,
    source VARCHAR(100) DEFAULT 'manual',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(kind, code)
);

-- Create LinkedInFacetAlias table
CREATE TABLE IF NOT EXISTS "LinkedInFacetAlias" (
    id SERIAL PRIMARY KEY,
    "facetId" INTEGER NOT NULL,
    alias VARCHAR(500) NOT NULL,
    normalized VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    FOREIGN KEY ("facetId") REFERENCES "LinkedInFacet"(id) ON DELETE CASCADE,
    UNIQUE("facetId", normalized)
);

-- Create session_state table
CREATE TABLE IF NOT EXISTS session_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT UNIQUE NOT NULL,
    state JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert sample data for testing
INSERT INTO "LinkedInFacet" (kind, code, name, source) VALUES
('location', '101452733', 'Australia', 'manual'),
('location', '102713980', 'India', 'manual'),
('location', '103644278', 'United States', 'manual'),
('location', '101282230', 'Germany', 'manual'),
('location', '101165590', 'United Kingdom', 'manual'),
('location', '104305776', 'UAE', 'manual'),
('location', '106808692', 'Singapore', 'manual'),
('location', '105117694', 'Saudi Arabia', 'manual'),
('location', '105015875', 'France', 'llm_resolved'),
('industry', '96', 'IT Services', 'manual'),
('industry', '4', 'Computer Software', 'manual'),
('industry', '73', 'Consulting', 'manual')
ON CONFLICT (kind, code) DO NOTHING;

-- Insert sample aliases
INSERT INTO "LinkedInFacetAlias" ("facetId", alias, normalized) VALUES
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'Australia'), 'Australia', 'australia'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'India'), 'India', 'india'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'United States'), 'United States', 'united states'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'United States'), 'USA', 'usa'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'United States'), 'US', 'us'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'Germany'), 'Germany', 'germany'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'United Kingdom'), 'United Kingdom', 'united kingdom'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'United Kingdom'), 'UK', 'uk'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'UAE'), 'UAE', 'uae'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'UAE'), 'United Arab Emirates', 'united arab emirates'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'Singapore'), 'Singapore', 'singapore'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'Saudi Arabia'), 'Saudi Arabia', 'saudi arabia'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'Saudi Arabia'), 'Saudi', 'saudi'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'Saudi Arabia'), 'KSA', 'ksa'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'France'), 'France', 'france'),
((SELECT id FROM "LinkedInFacet" WHERE kind = 'location' AND name = 'France'), 'FR', 'fr')
ON CONFLICT ("facetId", normalized) DO NOTHING;

-- Display results
SELECT 'LinkedInFacet table created with data:' as info;
SELECT kind, code, name, source FROM "LinkedInFacet" ORDER BY kind, name;

SELECT 'LinkedInFacetAlias table created with data:' as info;
SELECT fa.alias, fa.normalized, f.name as facet_name, f.kind 
FROM "LinkedInFacetAlias" fa 
JOIN "LinkedInFacet" f ON fa."facetId" = f.id 
ORDER BY f.kind, fa.alias;
