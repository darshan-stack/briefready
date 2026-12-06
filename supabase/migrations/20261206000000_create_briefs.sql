-- BriefReady saved brief history. Apply only to a dedicated BriefReady Supabase project.
create table if not exists public.briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  source_request text not null check (char_length(source_request) between 1 and 8000),
  analysis jsonb not null check (jsonb_typeof(analysis) = 'object'),
  content text not null check (char_length(content) <= 30000),
  created_at timestamptz not null default now()
);

create index if not exists briefs_user_created_at_idx on public.briefs (user_id, created_at desc);
alter table public.briefs enable row level security;
revoke all on table public.briefs from anon, public;
grant select, insert, delete on table public.briefs to authenticated;

drop policy if exists "Users can read their own briefs" on public.briefs;
create policy "Users can read their own briefs" on public.briefs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users can save their own briefs" on public.briefs;
create policy "Users can save their own briefs" on public.briefs
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own briefs" on public.briefs;
create policy "Users can delete their own briefs" on public.briefs
  for delete to authenticated using ((select auth.uid()) = user_id);
