-- Initial Dhun schema, derived from the queries in app/ and components/.
-- Intended for an empty project; fails if any of these tables already exist.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  album_id text not null,
  album_name text not null,
  artist_name text not null,
  cover_url text,
  -- Limits below mirror insertLogSchema in lib/validation/logs.ts.
  rating numeric(2, 1) not null
    check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2)),
  shelves text[] not null
    check (
      cardinality(shelves) > 0
      and shelves <@ array['listened', 'want to listen']
    ),
  review_text text not null default '' check (char_length(review_text) <= 2000),
  genre text,
  created_at timestamptz not null default now()
);

create index logs_user_id_created_at_idx on public.logs (user_id, created_at desc);
create index logs_created_at_idx on public.logs (created_at desc);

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
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create index ranked_lists_user_id_created_at_idx
  on public.ranked_lists (user_id, created_at desc);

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

-- Not unique: reordering updates each row separately, so two items can
-- briefly share a rank.
create index ranked_list_items_list_id_rank_idx
  on public.ranked_list_items (list_id, rank);

-- Row level security. The browser talks to these tables with the public anon
-- key, so these policies are what protects user data.

alter table public.profiles enable row level security;
alter table public.logs enable row level security;
alter table public.follows enable row level security;
alter table public.ranked_lists enable row level security;
alter table public.ranked_list_items enable row level security;

grant select on public.profiles, public.logs to anon;
grant select, insert, update, delete
  on public.profiles, public.logs, public.follows,
     public.ranked_lists, public.ranked_list_items
  to authenticated, service_role;

-- Profiles and logs are public: they back profile pages, log pages and the
-- global feed.
create policy "Profiles are publicly readable"
  on public.profiles for select using (true);
create policy "Users can create their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Logs are publicly readable"
  on public.logs for select using (true);
create policy "Users can create their own logs"
  on public.logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own logs"
  on public.logs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own logs"
  on public.logs for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own follows"
  on public.follows for select to authenticated
  using ((select auth.uid()) = follower_id);
create policy "Users can follow others"
  on public.follows for insert to authenticated
  with check ((select auth.uid()) = follower_id);
create policy "Users can unfollow others"
  on public.follows for delete to authenticated
  using ((select auth.uid()) = follower_id);

-- Ranked lists are only shown to their owner.
create policy "Users can manage their own ranked lists"
  on public.ranked_lists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Users can manage items in their own ranked lists"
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
