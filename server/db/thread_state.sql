create table if not exists app_thread_state (
  thread_id  text primary key,
  user_id    text,
  plan_json  jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_thread_state_updated_at on app_thread_state(updated_at desc);
