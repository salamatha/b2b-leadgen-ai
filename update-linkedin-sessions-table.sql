-- Update linkedin_sessions table to add profile_data column and remove screenshot-related columns

-- Add profile_data column if it doesn't exist
ALTER TABLE linkedin_sessions 
ADD COLUMN IF NOT EXISTS profile_data JSONB;

-- Remove screenshot-related columns if they exist
ALTER TABLE linkedin_sessions 
DROP COLUMN IF EXISTS login_screenshots;

-- Update the view to include profile_data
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

-- Grant permissions on the updated view
GRANT SELECT ON linkedin_sessions_with_screenshots TO authenticated;

-- Create index on profile_data for better performance
CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_profile_data ON linkedin_sessions USING GIN (profile_data);

-- Update any existing sessions to have empty profile_data if null
UPDATE linkedin_sessions 
SET profile_data = '{}'::jsonb 
WHERE profile_data IS NULL;
