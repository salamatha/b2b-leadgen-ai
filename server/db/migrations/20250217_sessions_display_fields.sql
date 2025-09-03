-- Add display fields to sessions table
-- Run this in Supabase SQL editor when ready to add the display columns

alter table public.sessions
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists headline text;

-- Optional: Backfill provider for existing rows that might be missing it
update public.sessions
set provider = 'linkedin'
where provider is null and (account_key like 'handle:%' or cookies is not null);
