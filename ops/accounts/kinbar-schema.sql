-- Kinbar accounts and cloud backup (build 22). Supabase project "Kinbar" (ufbjfehthmminwimdyss).
-- One row per workout and one profile row per lifter. Row-level security: a signed-in lifter
-- can only see and change their own rows. The app never sends a user id: it is the login's.

create table public.kinbar_profiles (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  doc        jsonb not null default '{}'::jsonb check (pg_column_size(doc) < 2000000),
  updated    bigint not null default 0,             -- when it changed on the phone (ms)
  changed_at timestamptz not null default now()
);

create table public.kinbar_workouts (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null check (length(id) <= 200),
  doc        jsonb check (pg_column_size(doc) < 1000000), -- null once deleted
  updated    bigint not null default 0,             -- when it changed (or was deleted) on the phone
  deleted    boolean not null default false,
  changed_at timestamptz not null default now(),    -- when the server got it; phones ask "since when"
  primary key (user_id, id)
);
create index kinbar_workouts_changed on public.kinbar_workouts (user_id, changed_at, id);

-- The newest version of each row wins: an older copy from another phone is skipped, and a
-- delete wins over a workout saved at the same moment (same rule as mergeData in the app).
create function public.kinbar_keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated < old.updated then return null; end if;
    if tg_table_name = 'kinbar_workouts' then
      if old.deleted and not new.deleted and new.updated = old.updated then return null; end if;
    end if;
  end if;
  new.changed_at := clock_timestamp();
  return new;
end; $$;
create trigger keep_newest before insert or update on public.kinbar_profiles
  for each row execute function public.kinbar_keep_newest();
create trigger keep_newest before insert or update on public.kinbar_workouts
  for each row execute function public.kinbar_keep_newest();

alter table public.kinbar_profiles enable row level security;
alter table public.kinbar_workouts enable row level security;
create policy "own: read"   on public.kinbar_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "own: insert" on public.kinbar_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own: update" on public.kinbar_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own: read"   on public.kinbar_workouts for select to authenticated using ((select auth.uid()) = user_id);
create policy "own: insert" on public.kinbar_workouts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own: update" on public.kinbar_workouts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.kinbar_profiles, public.kinbar_workouts from anon, authenticated;
grant select, insert, update on public.kinbar_profiles, public.kinbar_workouts to authenticated;

-- "Delete account" in Settings: removes the caller's login; both tables follow (cascade).
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end; $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.kinbar_keep_newest() from public, anon, authenticated;
