-- Migration script to update linkedin_sessions table for multi-session support
-- Run this script to update your existing database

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

-- Add foreign key constraint (optional, uncomment if you want referential integrity)
-- ALTER TABLE agents ADD CONSTRAINT fk_agents_linkedin_session 
-- FOREIGN KEY (linkedin_session_id) REFERENCES linkedin_sessions(id) ON DELETE SET NULL;

-- Clean up backup table (uncomment when you're sure the migration worked)
-- DROP TABLE linkedin_sessions_backup;
