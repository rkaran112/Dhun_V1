-- Initial schema for Dhun, derived from the queries in app/, components/ and
-- lib/validation/logs.ts.
--
-- Uses plain "create table" on purpose: on a database that already has these
-- tables it fails instead of silently skipping any differences.

begin;

-- Profiles: one row per auth user, upserted by the home page on sign-in.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (length(username) > 0),
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Logs: an album a user has listened to or wants to listen to.
create table public.logs (
  id uuid primary key default gen_random_uuid(),
  -- References auth.users rather than profiles so that a failed profile sync
  -- does not stop someone from logging an album.
  user_id uuid not null references auth.users (id) on delete cascade,
  album_id text not null check (length(album_id) > 0),
  album_name text not null check (length(album_name) > 0),
  artist_name text not null check (length(artist_name) > 0),
  cover_url text,
  -- These three checks mirror insertLogSchema in lib/validation/logs.ts.
  rating numeric(3, 2) not null
    check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2)),
  shelves text[] not null
    check (
      cardinality(shelves) > 0
      and shelves <@ array['listened', 'want to listen']
    ),
  review_text text default '' check (char_length(review_text) <= 2000),
  -- Read by the logbook and diagnostics pages; nothing writes it yet.
  genre text,
  created_at timestamptz not null default now()
);

create index logs_user_id_created_at_idx
  on public.logs (user_id, created_at desc);
create index logs_created_at_idx on public.logs (created_at desc);

-- Follows: powers the "Following Network" feed.
create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followed_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index follows_followed_id_idx on public.follows (followed_id);

create table public.ranked_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) > 0),
  description text,
  created_at timestamptz not null default now()
);

create index ranked_lists_user_id_created_at_idx
  on public.ranked_lists (user_id, created_at desc);

create table public.ranked_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.ranked_lists (id) on delete cascade,
  album_id text not null check (length(album_id) > 0),
  album_name text not null,
  artist_name text not null,
  cover_url text,
  -- Not unique per list: reordering updates each row in its own request, so
  -- two items briefly share a rank.
  rank integer not null check (rank > 0)
);

create index ranked_list_items_list_id_rank_idx
  on public.ranked_list_items (list_id, rank);

-- Row level security. The browser queries these tables directly with the
-- public anon key, so these policies are the access control.
alter table public.profiles enable row level security;
alter table public.logs enable row level security;
alter table public.follows enable row level security;
alter table public.ranked_lists enable row level security;
alter table public.ranked_list_items enable row level security;

-- Start from no privileges, then grant only what the app needs.
revoke all on
  public.profiles, public.logs, public.follows,
  public.ranked_lists, public.ranked_list_items
  from anon, authenticated;

grant select on public.profiles, public.logs to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, update, delete on public.logs to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select, insert, update, delete
  on public.ranked_lists, public.ranked_list_items to authenticated;
grant all on
  public.profiles, public.logs, public.follows,
  public.ranked_lists, public.ranked_list_items
  to service_role;

-- Profiles and logs are public: the global feed, profile pages and log detail
-- pages show them to everyone.
create policy "Profiles are publicly readable"
  on public.profiles for select using (true);
create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Logs are publicly readable"
  on public.logs for select using (true);
create policy "Users create their own logs"
  on public.logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users update their own logs"
  on public.logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users delete their own logs"
  on public.logs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Follows and ranked lists are private to the user who owns them.
create policy "Users read who they follow"
  on public.follows for select to authenticated
  using ((select auth.uid()) = follower_id);
create policy "Users follow others as themselves"
  on public.follows for insert to authenticated
  with check ((select auth.uid()) = follower_id);
create policy "Users unfollow as themselves"
  on public.follows for delete to authenticated
  using ((select auth.uid()) = follower_id);

create policy "Users manage their own ranked lists"
  on public.ranked_lists for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage items in their own ranked lists"
  on public.ranked_list_items for all to authenticated
  using (
    exists (
      select 1 from public.ranked_lists
      where ranked_lists.id = ranked_list_items.list_id
        and ranked_lists.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.ranked_lists
      where ranked_lists.id = ranked_list_items.list_id
        and ranked_lists.user_id = (select auth.uid())
    )
  );

commit;
