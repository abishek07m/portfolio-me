-- Run once in Supabase SQL Editor (safe to run again).
-- All portfolio data is read/written by the Vercel server, not the browser.
begin;
create table if not exists public.portfolio_state (
  id text primary key check (id = 'main'),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.portfolio_state enable row level security;
revoke all on table public.portfolio_state from anon, authenticated, public;
grant select, insert, update on table public.portfolio_state to service_role;

-- Public delivery for website assets, with no public upload policy.
-- Only authenticated Vercel admin requests issue a signed, one-file upload URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media', 'portfolio-media', true, 8388608,
        array['image/jpeg','image/png','image/webp','application/pdf']::text[])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
commit;
