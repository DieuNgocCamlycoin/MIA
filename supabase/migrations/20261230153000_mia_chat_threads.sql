-- Account chat history sync for MIA free accounts (bé Ngọc chốt 30/12/2026).
-- Apply after approval. Until this migration is applied, the client detects
-- the missing table and reports sync as pending instead of promising it.
create table public.mia_chat_threads (
  id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 90),
  turns jsonb not null check (jsonb_typeof(turns) = 'array' and jsonb_array_length(turns) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id)
);
create index mia_chat_threads_owner_updated
  on public.mia_chat_threads (owner_id, updated_at desc);
alter table public.mia_chat_threads enable row level security;
revoke all on public.mia_chat_threads from public, anon, authenticated;
grant select, insert, update, delete on public.mia_chat_threads to authenticated;
create policy "Own chat history only" on public.mia_chat_threads
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
