-- Supabase Migration Script for Multi-Session LinkedIn Management
-- Run this in your Supabase SQL Editor

-- First, backup existing data
CREATE TABLE IF NOT EXISTS linkedin_sessions_backup AS 
SELECT * FROM linkedin_sessions;

-- Drop the old table
DROP TABLE IF EXISTS linkedin_sessions;

-- Create the new table with multi-session support
CREATE TABLE linkedin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  email text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  storage_state jsonb NOT NULL,
  session_json jsonb,
  last_used_at timestamptz
);

-- Create indexes
CREATE INDEX linkedin_sessions_user_idx ON linkedin_sessions(user_id);
CREATE INDEX linkedin_sessions_user_active_idx ON linkedin_sessions(user_id, is_active);

-- Migrate existing data if any
INSERT INTO linkedin_sessions (id, user_id, name, email, is_active, created_at, updated_at, storage_state, session_json, last_used_at)
SELECT 
  gen_random_uuid() as id,
  user_id,
  'Default Session' as name,
  null as email,
  true as is_active,
  COALESCE(created_at, now()) as created_at,
  COALESCE(updated_at, now()) as updated_at,
  storage_state,
  session_json,
  null as last_used_at
FROM linkedin_sessions_backup
WHERE storage_state IS NOT NULL;

-- Add linkedin_session_id column to agents table if it doesn't exist
ALTER TABLE agents ADD COLUMN IF NOT EXISTS linkedin_session_id uuid;

-- Create index for the new column
CREATE INDEX IF NOT EXISTS agents_linkedin_session_idx ON agents(linkedin_session_id);

-- Enable Row Level Security (RLS) for Supabase
ALTER TABLE linkedin_sessions ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for linkedin_sessions
CREATE POLICY "Users can view their own sessions" ON linkedin_sessions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own sessions" ON linkedin_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own sessions" ON linkedin_sessions
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own sessions" ON linkedin_sessions
  FOR DELETE USING (auth.uid() = user_id);

-- Clean up backup table (uncomment when you're sure the migration worked)
-- DROP TABLE linkedin_sessions_backup;
