-- Drop unused tables while preserving chat functionality
-- Run this ONLY after confirming your chat works with existing tables

-- First, let's see what tables currently exist
SELECT 'Current tables in database:' as info;
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Required tables for chat (DO NOT REMOVE THESE)
SELECT 'Required tables for chat (DO NOT REMOVE):' as info;

SELECT 'session_state exists:' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'session_state') as exists;

SELECT 'LinkedInFacet exists:' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'LinkedInFacet') as exists;

SELECT 'LinkedInFacetAlias exists:' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'LinkedInFacetAlias') as exists;

-- Unused tables that can be safely removed
SELECT 'Unused tables that can be removed:' as info;

-- Check which unused tables exist
SELECT 'linkedin_geo exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_geo') as exists;

SELECT 'linkedin_geo_alias exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_geo_alias') as exists;

SELECT 'linkedin_industry exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_industry') as exists;

SELECT 'linkedin_industry_alias exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_industry_alias') as exists;

SELECT 'linkedin_title exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_title') as exists;

SELECT 'linkedin_title_alias exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_title_alias') as exists;

SELECT 'linkedin_company_size exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_company_size') as exists;

SELECT 'linkedin_network exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'linkedin_network') as exists;

SELECT 'app_facet_def exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'app_facet_def') as exists;

SELECT 'app_facet_option exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'app_facet_option') as exists;

SELECT 'app_facet_option_alias exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'app_facet_option_alias') as exists;

SELECT 'app_search_history exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'app_search_history') as exists;

-- Check unused views
SELECT 'vw_linkedin_geo_lookup exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'vw_linkedin_geo_lookup') as exists;

SELECT 'vw_linkedin_industry_lookup exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'vw_linkedin_industry_lookup') as exists;

SELECT 'vw_linkedin_title_lookup exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'vw_linkedin_title_lookup') as exists;

SELECT 'vw_app_facet_option_lookup exists (UNUSED):' as table_name, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'vw_app_facet_option_lookup') as exists;

-- Now the actual cleanup commands
-- Drop unused legacy tables
DROP TABLE IF EXISTS linkedin_geo CASCADE;
DROP TABLE IF EXISTS linkedin_geo_alias CASCADE;
DROP TABLE IF EXISTS linkedin_industry CASCADE;
DROP TABLE IF EXISTS linkedin_industry_alias CASCADE;
DROP TABLE IF EXISTS linkedin_title CASCADE;
DROP TABLE IF EXISTS linkedin_title_alias CASCADE;
DROP TABLE IF EXISTS linkedin_company_size CASCADE;
DROP TABLE IF EXISTS linkedin_network CASCADE;

-- Drop unused app facet tables
DROP TABLE IF EXISTS app_facet_def CASCADE;
DROP TABLE IF EXISTS app_facet_option CASCADE;
DROP TABLE IF EXISTS app_facet_option_alias CASCADE;
DROP TABLE IF EXISTS app_search_history CASCADE;

-- Drop unused views
DROP VIEW IF EXISTS vw_linkedin_geo_lookup CASCADE;
DROP VIEW IF EXISTS vw_linkedin_industry_lookup CASCADE;
DROP VIEW IF EXISTS vw_linkedin_title_lookup CASCADE;
DROP VIEW IF EXISTS vw_app_facet_option_lookup CASCADE;

-- Drop unused functions (if they exist)
DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE;
DROP FUNCTION IF EXISTS cleanup_old_sessions() CASCADE;

-- Cleanup confirmation
SELECT 'Cleanup completed! Remaining tables:' as info;
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Final check - only these tables should remain:
SELECT 'Final verification - Required tables:' as info;
SELECT 'session_state' as required_table, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'session_state') as exists
UNION ALL
SELECT 'LinkedInFacet' as required_table, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'LinkedInFacet') as exists
UNION ALL
SELECT 'LinkedInFacetAlias' as required_table, 
       EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'LinkedInFacetAlias') as exists;
