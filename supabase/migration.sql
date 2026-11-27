-- Secret Bear 🐻 — single migration. Run once in Supabase SQL Editor.
-- All access goes through the Next.js server with the database connection string;
-- RLS is enabled with no policies so the public anon/REST API cannot read anything.

create extension if not exists pgcrypto;

-- Own schema so this can live inside an existing database/project without touching other tables.
create schema if not exists secret_bear;
revoke all on schema secret_bear from public;

create table if not exists secret_bear.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  admin_key_hash text not null,
  status text not null default 'lobby' check (status in ('lobby', 'started', 'revealed')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  revealed_at timestamptz
);

create table if not exists secret_bear.participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references secret_bear.rooms(id) on delete cascade,
  name text not null,
  sort int not null,
  pin_hash text,
  claimed_at timestamptz,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  recipient_id uuid references secret_bear.participants(id),
  kindness_mission text,
  funny_mission text,
  kindness_done boolean not null default false,
  funny_done boolean not null default false,
  gift_done boolean not null default false,
  box_opened boolean not null default false,
  guess_id uuid references secret_bear.participants(id),
  unique (room_id, name),
  unique (room_id, recipient_id)
);

create table if not exists secret_bear.sessions (
  token_hash text primary key,
  participant_id uuid not null references secret_bear.participants(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- One thread per giver→recipient pair. from_giver says which side wrote the message.
create table if not exists secret_bear.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references secret_bear.rooms(id) on delete cascade,
  giver_id uuid not null references secret_bear.participants(id) on delete cascade,
  from_giver boolean not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists messages_thread_idx on secret_bear.messages (giver_id, id);
create index if not exists participants_room_idx on secret_bear.participants (room_id, sort);

alter table secret_bear.rooms enable row level security;
alter table secret_bear.participants enable row level security;
alter table secret_bear.sessions enable row level security;
alter table secret_bear.messages enable row level security;
