-- Create session_state table for chat functionality
-- This is required for chat to work properly

CREATE TABLE IF NOT EXISTS session_state (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  state JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast session lookups
CREATE INDEX IF NOT EXISTS idx_session_state_session_id ON session_state(session_id);

-- RLS (Row Level Security) - allow all operations for now
ALTER TABLE session_state ENABLE ROW LEVEL SECURITY;

-- Policy to allow all operations (adjust as needed for your auth setup)
CREATE POLICY "Allow all operations on session_state" ON session_state
  FOR ALL USING (true);

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to automatically update updated_at
CREATE TRIGGER update_session_state_updated_at
  BEFORE UPDATE ON session_state
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Optional: Clean up old sessions (older than 7 days)
-- Run this periodically or as a cron job
-- DELETE FROM session_state WHERE updated_at < NOW() - INTERVAL '7 days';

-- Verify table creation
SELECT 'session_state table created successfully!' as status;
SELECT 'Table structure:' as info;
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'session_state' 
ORDER BY ordinal_position;
