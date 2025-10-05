-- Migration script to move existing data to unified_data table
-- This script preserves all existing functionality while creating the unified structure

-- Step 1: Create the unified_data table (if not exists)
\i schema/unified_data.sql

-- Step 2: Migrate LinkedInFacet data
INSERT INTO unified_data (table_name, record_key, data, source)
SELECT 
    'linkedin_facets' as table_name,
    CONCAT(UPPER(REPLACE(name, ' ', '_')), '_ID') as record_key,
    jsonb_build_object(
        'kind', kind,
        'code', code,
        'name', name
    ) as data,
    COALESCE(source, 'manual') as source
FROM "LinkedInFacet"
WHERE NOT EXISTS (
    SELECT 1 FROM unified_data 
    WHERE table_name = 'linkedin_facets' 
    AND record_key = CONCAT(UPPER(REPLACE("LinkedInFacet".name, ' ', '_')), '_ID')
);

-- Step 3: Migrate LinkedInFacetAlias data (as additional records)
INSERT INTO unified_data (table_name, record_key, data, source)
SELECT 
    'linkedin_facets' as table_name,
    CONCAT(UPPER(REPLACE(alias, ' ', '_')), '_ID') as record_key,
    jsonb_build_object(
        'kind', f.kind,
        'code', f.code,
        'name', alias,
        'alias_for', f.name
    ) as data,
    'alias' as source
FROM "LinkedInFacetAlias" fa
JOIN "LinkedInFacet" f ON fa."facetId" = f.id
WHERE NOT EXISTS (
    SELECT 1 FROM unified_data 
    WHERE table_name = 'linkedin_facets' 
    AND record_key = CONCAT(UPPER(REPLACE(fa.alias, ' ', '_')), '_ID')
);

-- Step 4: Migrate session_state data
INSERT INTO unified_data (table_name, record_key, data, source)
SELECT 
    'session_state' as table_name,
    session_id as record_key,
    state as data,
    'migrated' as source
FROM session_state
WHERE NOT EXISTS (
    SELECT 1 FROM unified_data 
    WHERE table_name = 'session_state' 
    AND record_key = session_state.session_id
);

-- Step 5: Migrate users data (if exists)
INSERT INTO unified_data (table_name, record_key, data, source)
SELECT 
    'users' as table_name,
    email as record_key,
    jsonb_build_object(
        'name', name,
        'email', email,
        'role', COALESCE(role, 'user')
    ) as data,
    'migrated' as source
FROM users
WHERE NOT EXISTS (
    SELECT 1 FROM unified_data 
    WHERE table_name = 'users' 
    AND record_key = users.email
);

-- Step 6: Migrate leads data (if exists)
INSERT INTO unified_data (table_name, record_key, data, source)
SELECT 
    'leads' as table_name,
    id::text as record_key,
    jsonb_build_object(
        'name', name,
        'company', company,
        'location', location,
        'title', title,
        'linkedin_url', linkedin_url
    ) as data,
    'migrated' as source
FROM leads
WHERE NOT EXISTS (
    SELECT 1 FROM unified_data 
    WHERE table_name = 'leads' 
    AND record_key = leads.id::text
);

-- Step 7: Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_unified_table_key ON unified_data(table_name, record_key);
CREATE INDEX IF NOT EXISTS idx_unified_source ON unified_data(source);
CREATE INDEX IF NOT EXISTS idx_unified_created ON unified_data(created_at);

-- Step 8: Verify migration
SELECT 
    table_name,
    COUNT(*) as record_count,
    MIN(created_at) as earliest_record,
    MAX(updated_at) as latest_update
FROM unified_data
GROUP BY table_name
ORDER BY table_name;

-- Step 9: Show sample data
SELECT 
    table_name,
    record_key,
    data->>'kind' as kind,
    data->>'code' as code,
    data->>'name' as name,
    source
FROM unified_data
WHERE table_name = 'linkedin_facets'
LIMIT 10;

-- Migration completed successfully
SELECT 'Migration to unified_data table completed successfully!' as status;
