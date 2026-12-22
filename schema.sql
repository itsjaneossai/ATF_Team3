create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text,
  auth_user_id text unique,
  created_at timestamptz not null default now()
);

alter table users alter column password_hash drop not null;
alter table users add column if not exists auth_user_id text;
create unique index if not exists users_auth_user_id_idx on users(auth_user_id) where auth_user_id is not null;

create table if not exists lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  text text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists items_list_id_idx on items(list_id);
