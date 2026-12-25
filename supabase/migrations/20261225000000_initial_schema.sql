-- Initial schema for Dhun: profiles, logs, follows and ranked lists.
--
-- The browser talks to these tables directly with the public anon key, so
-- row level security is what protects user data. Every table must keep it on.

-- Profiles -------------------------------------------------------------------
-- Upserted by the home page the first time a user signs in.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Logs -----------------------------------------------------------------------
-- Constraints mirror insertLogSchema in lib/validation/logs.ts.
-- user_id points at auth.users rather than profiles so that a failed profile
-- sync does not stop someone from logging an album.

create table public.logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  album_id text not null check (album_id <> ''),
  album_name text not null check (album_name <> ''),
  artist_name text not null check (artist_name <> ''),
  cover_url text,
  rating numeric(2, 1) not null
    check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2)),
  shelves text[] not null
    check (
      cardinality(shelves) > 0
      and shelves <@ array['listened', 'want to listen']::text[]
    ),
  review_text text not null default '' check (char_length(review_text) <= 2000),
  genre text,
  created_at timestamptz not null default now()
);

create index logs_user_id_created_at_idx on public.logs (user_id, created_at desc);
create index logs_created_at_idx on public.logs (created_at desc);

-- Follows --------------------------------------------------------------------

create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followed_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index follows_followed_id_idx on public.follows (followed_id);

-- Ranked lists ---------------------------------------------------------------

create table public.ranked_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create index ranked_lists_user_id_created_at_idx
  on public.ranked_lists (user_id, created_at desc);

-- (list_id, rank) is deliberately not unique: reordering updates each row in a
-- separate request, so two items briefly share a rank.
create table public.ranked_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.ranked_lists (id) on delete cascade,
  album_id text not null,
  album_name text not null,
  artist_name text not null,
  cover_url text,
  rank integer not null check (rank > 0),
  created_at timestamptz not null default now()
);

create index ranked_list_items_list_id_rank_idx
  on public.ranked_list_items (list_id, rank);

-- Privileges -----------------------------------------------------------------
-- Start from nothing so the result does not depend on project defaults.

revoke all on public.profiles, public.logs, public.follows,
  public.ranked_lists, public.ranked_list_items from anon, authenticated;

grant select on public.profiles, public.logs to anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.logs, public.ranked_lists,
  public.ranked_list_items to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant all on public.profiles, public.logs, public.follows,
  public.ranked_lists, public.ranked_list_items to service_role;

-- Row level security ---------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.logs enable row level security;
alter table public.follows enable row level security;
alter table public.ranked_lists enable row level security;
alter table public.ranked_list_items enable row level security;

-- Profiles and logs are public: they back the global feed and profile pages.
create policy "Profiles are viewable by everyone"
  on public.profiles for select using (true);
create policy "Users can create their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Logs are viewable by everyone"
  on public.logs for select using (true);
create policy "Users can create their own logs"
  on public.logs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users can update their own logs"
  on public.logs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users can delete their own logs"
  on public.logs for delete to authenticated
  using (user_id = (select auth.uid()));

-- Follows are visible only to the two people involved.
create policy "Users can view follows they are part of"
  on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, followed_id));
create policy "Users can follow others"
  on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()));
create policy "Users can unfollow others"
  on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

-- Ranked lists are private: only the owner's archives page reads them.
create policy "Users can manage their own ranked lists"
  on public.ranked_lists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users can manage items in their own ranked lists"
  on public.ranked_list_items for all to authenticated
  using (
    exists (
      select 1 from public.ranked_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.ranked_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );
