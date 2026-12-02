import { CATEGORIES } from '../shared/categories.js';

const categoryList = CATEGORIES.map((c) => `'${c}'`).join(', ');

// Idempotent: safe to run on every start (PGlite) or once against Supabase (`npm run db:setup`).
export const SCHEMA_SQL = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  year text,
  major text,
  avatar_url text,
  last_visibility jsonb,
  created_at timestamptz not null default now()
);

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists group_members (
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references users(id) on delete cascade,
  addressee_id uuid not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (requester_id <> addressee_id)
);
-- One row per pair of users, whichever direction the request went.
create unique index if not exists friendships_pair
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table if not exists outings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references users(id) on delete cascade,
  what text not null check (char_length(what) between 1 and 100),
  category text not null check (category in (${categoryList})),
  place_name text not null check (char_length(place_name) between 1 and 200),
  lat double precision,
  lng double precision,
  starts_at timestamptz not null,
  expected_size int not null check (expected_size between 2 and 20),
  hard_limit boolean not null default false,
  is_public boolean not null default true,
  share_with_friends boolean not null default false,
  estimated_cost numeric(6,2) check (estimated_cost is null or estimated_cost between 0 and 999.99),
  repeat_days int[] not null default '{}',
  series_id uuid,
  requires_approval boolean not null default false,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists outings_starts_at on outings (starts_at);
create index if not exists outings_host on outings (host_id);
create index if not exists outings_series on outings (series_id);

create table if not exists outing_groups (
  outing_id uuid not null references outings(id) on delete cascade,
  group_id uuid not null references groups(id) on delete cascade,
  primary key (outing_id, group_id)
);

create table if not exists outing_members (
  outing_id uuid not null references outings(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status text not null default 'joined' check (status in ('joined', 'requested')),
  joined_at timestamptz not null default now(),
  primary key (outing_id, user_id)
);
create index if not exists outing_members_user on outing_members (user_id);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references users(id) on delete cascade,
  outing_id uuid references outings(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  check (outing_id is not null or user_id is not null)
);

create table if not exists blocks (
  blocker_id uuid not null references users(id) on delete cascade,
  blocked_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  outing_id uuid references outings(id) on delete cascade,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on notifications (user_id) where read_at is null;

-- Supabase also serves the public schema straight to browsers through its own API and anon key.
-- Row-level security with no policies closes that door: every read and write goes through this
-- server, which connects as the table owner and applies the visibility rule in server/sql.js.
-- (supabase/realtime.sql adds the one read policy that live attendee updates need.)
alter table users enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table friendships enable row level security;
alter table outings enable row level security;
alter table outing_groups enable row level security;
alter table outing_members enable row level security;
alter table reports enable row level security;
alter table blocks enable row level security;
alter table notifications enable row level security;
`;
