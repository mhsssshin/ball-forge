-- Ball Forge: asynchronous ghost PvP builds.
-- Run once in the Supabase SQL editor (safe to run again). Until then the game uses its built-in ghosts.
--
-- Writing: the client upserts its own row by player_id
--   POST /rest/v1/ball_forge_ghosts?on_conflict=player_id
--   Prefer: resolution=merge-duplicates
--
-- Limit of this design: there is no sign-in, so the database cannot tell whose player_id a request
-- carries. Anyone holding the publishable key can insert or update ANY row, including another
-- player's (player_id is readable). The checks below only bound what can be written. Ratings are
-- reported by the client. For a trusted ladder, turn on Supabase anonymous sign-in and replace the
-- insert/update policies with:  auth.uid() = player_id

create table if not exists public.ball_forge_ghosts (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null unique,
  nickname    text not null check (char_length(nickname) between 2 and 16),
  build_json  jsonb not null check (jsonb_typeof(build_json) = 'object' and pg_column_size(build_json) <= 2048),
  rating      integer not null default 1000 check (rating between 100 and 4000),
  wins        integer not null default 0 check (wins between 0 and 1000000),
  losses      integer not null default 0 check (losses between 0 and 1000000),
  tier        text not null default 'bronze' check (tier in ('bronze', 'silver', 'gold', 'platinum', 'diamond', 'master')),
  updated_at  timestamptz not null default now()
);

create index if not exists ball_forge_ghosts_updated_idx on public.ball_forge_ghosts (updated_at desc);
create index if not exists ball_forge_ghosts_rating_idx on public.ball_forge_ghosts (rating);

create or replace function public.ball_forge_ghosts_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists ball_forge_ghosts_touch on public.ball_forge_ghosts;
create trigger ball_forge_ghosts_touch
  before insert or update on public.ball_forge_ghosts
  for each row execute function public.ball_forge_ghosts_touch();

alter table public.ball_forge_ghosts enable row level security;

revoke all on public.ball_forge_ghosts from anon, authenticated;
grant select, insert, update on public.ball_forge_ghosts to anon, authenticated;

drop policy if exists ball_forge_ghosts_select on public.ball_forge_ghosts;
create policy ball_forge_ghosts_select on public.ball_forge_ghosts
  for select to anon, authenticated using (true);

drop policy if exists ball_forge_ghosts_insert on public.ball_forge_ghosts;
create policy ball_forge_ghosts_insert on public.ball_forge_ghosts
  for insert to anon, authenticated with check (true);

drop policy if exists ball_forge_ghosts_update on public.ball_forge_ghosts;
create policy ball_forge_ghosts_update on public.ball_forge_ghosts
  for update to anon, authenticated using (true) with check (true);
