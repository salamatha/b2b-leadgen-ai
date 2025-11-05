-- Manual SQL commands to update linkedin_sessions table
-- Run these commands in your database client (pgAdmin, DBeaver, etc.)

-- 1. Add profile_data column
ALTER TABLE linkedin_sessions 
ADD COLUMN IF NOT EXISTS profile_data JSONB;

-- 2. Remove screenshot-related columns (if they exist)
ALTER TABLE linkedin_sessions 
DROP COLUMN IF EXISTS login_screenshots;

-- 3. Update existing sessions to have empty profile_data
UPDATE linkedin_sessions 
SET profile_data = '{}'::jsonb 
WHERE profile_data IS NULL;

-- 4. Create index on profile_data for better performance
CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_profile_data 
ON linkedin_sessions USING GIN (profile_data);

-- 5. Update the view to include profile_data
DROP VIEW IF EXISTS linkedin_sessions_with_screenshots;

CREATE OR REPLACE VIEW linkedin_sessions_with_screenshots AS
SELECT 
  ls.id,
  ls.user_id,
  ls.session_name,
  ls.email,
  ls.session_status,
  ls.last_used_at,
  ls.expires_at,
  ls.created_at,
  ls.updated_at,
  ls.profile_data,
  COALESCE(ls.profile_data->>'fullName', 'Unknown') as profile_name,
  COALESCE(ls.profile_data->>'title', 'No title') as profile_title,
  COALESCE(ls.profile_data->>'profileUrl', '') as profile_url
FROM linkedin_sessions ls;

-- 6. Grant permissions
GRANT SELECT ON linkedin_sessions_with_screenshots TO authenticated;

-- 7. Verify the changes
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'linkedin_sessions' 
ORDER BY ordinal_position;
