-- Enhanced LinkedIn Sessions table for multiple sessions per user
-- Supports browser login, session storage, and screenshot capture

-- Drop the old table if it exists (after migration)
-- DROP TABLE IF EXISTS linkedin_sessions_old;

-- Create the new enhanced LinkedIn sessions table
CREATE TABLE IF NOT EXISTS linkedin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_name VARCHAR(255) NOT NULL, -- User-defined name like "Work Account", "Personal"
  email VARCHAR(255), -- LinkedIn account email
  storage_state JSONB NOT NULL, -- Playwright storage state
  browser_data JSONB, -- Additional browser data (cookies, local storage, etc.)
  login_screenshots JSONB, -- Array of screenshot URLs/paths during login process
  session_status VARCHAR(50) DEFAULT 'active' CHECK (session_status IN ('active', 'inactive', 'expired', 'error')),
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure unique session names per user
  UNIQUE(user_id, session_name)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_user_id ON linkedin_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_status ON linkedin_sessions(session_status);
CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_last_used ON linkedin_sessions(last_used_at);
CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_expires ON linkedin_sessions(expires_at);

-- RLS (Row Level Security)
ALTER TABLE linkedin_sessions ENABLE ROW LEVEL SECURITY;

-- Policy to allow users to access only their own sessions
CREATE POLICY "Users can manage their own LinkedIn sessions" ON linkedin_sessions
  FOR ALL USING (auth.uid() = user_id::text);

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_linkedin_sessions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to automatically update updated_at
CREATE TRIGGER update_linkedin_sessions_updated_at
  BEFORE UPDATE ON linkedin_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_linkedin_sessions_updated_at();

-- Function to update last_used_at when session is accessed
CREATE OR REPLACE FUNCTION update_linkedin_session_last_used(session_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE linkedin_sessions 
  SET last_used_at = NOW(), updated_at = NOW()
  WHERE id = session_id;
END;
$$ language 'plpgsql';

-- Create a table for storing login process screenshots
CREATE TABLE IF NOT EXISTS linkedin_login_screenshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES linkedin_sessions(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL, -- 1, 2, 3, etc. for login steps
  step_name VARCHAR(255) NOT NULL, -- "login_page", "email_entered", "password_entered", "success"
  screenshot_path VARCHAR(500) NOT NULL, -- Path to screenshot file
  screenshot_data BYTEA, -- Optional: store screenshot data directly
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure unique step numbers per session
  UNIQUE(session_id, step_number)
);

-- Create indexes for screenshots
CREATE INDEX IF NOT EXISTS idx_linkedin_login_screenshots_session_id ON linkedin_login_screenshots(session_id);
CREATE INDEX IF NOT EXISTS idx_linkedin_login_screenshots_step ON linkedin_login_screenshots(step_number);

-- RLS for screenshots
ALTER TABLE linkedin_login_screenshots ENABLE ROW LEVEL SECURITY;

-- Policy for screenshots (inherit from parent session)
CREATE POLICY "Users can access their session screenshots" ON linkedin_login_screenshots
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM linkedin_sessions 
      WHERE linkedin_sessions.id = linkedin_login_screenshots.session_id 
      AND linkedin_sessions.user_id::text = auth.uid()
    )
  );

-- Create a view for easy session management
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
  COUNT(lls.id) as screenshot_count,
  COALESCE(json_agg(
    json_build_object(
      'step_number', lls.step_number,
      'step_name', lls.step_name,
      'screenshot_path', lls.screenshot_path,
      'timestamp', lls.timestamp
    ) ORDER BY lls.step_number
  ) FILTER (WHERE lls.id IS NOT NULL), '[]'::json) as screenshots
FROM linkedin_sessions ls
LEFT JOIN linkedin_login_screenshots lls ON ls.id = lls.session_id
GROUP BY ls.id, ls.user_id, ls.session_name, ls.email, ls.session_status, 
         ls.last_used_at, ls.expires_at, ls.created_at, ls.updated_at;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON linkedin_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON linkedin_login_screenshots TO authenticated;
GRANT SELECT ON linkedin_sessions_with_screenshots TO authenticated;

-- Insert sample data for testing (optional)
-- INSERT INTO linkedin_sessions (user_id, session_name, email, storage_state, session_status) VALUES
-- (gen_random_uuid(), 'Work Account', 'work@example.com', '{"cookies": [], "origins": []}', 'active'),
-- (gen_random_uuid(), 'Personal Account', 'personal@example.com', '{"cookies": [], "origins": []}', 'active');
