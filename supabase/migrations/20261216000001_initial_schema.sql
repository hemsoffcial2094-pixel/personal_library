-- LIBRARY initial schema
-- UUID keys, ownership on every row, RLS on every table, private Storage bucket.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  onboarding_completed boolean not null default false,
  daily_goal_minutes integer not null default 20 check (daily_goal_minutes between 5 and 600),
  reading_theme text not null default 'paper' check (reading_theme in ('paper', 'sepia', 'ink')),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  author text not null default '' check (char_length(author) <= 200),
  description text not null default '' check (char_length(description) <= 4000),
  storage_path text not null,
  cover_path text,
  cover_color text not null default 'bronze' check (cover_color in ('umber', 'bronze', 'forest', 'slate', 'wine', 'sand', 'midnight')),
  genre text not null default '' check (char_length(genre) <= 80),
  published_year integer check (published_year between 1 and 2100),
  page_count integer not null default 1 check (page_count >= 1),
  file_size bigint not null default 0 check (file_size >= 0),
  is_favorite boolean not null default false,
  status text not null default 'unread' check (status in ('unread', 'reading', 'completed')),
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, storage_path)
);

create index books_user_created_idx on public.books (user_id, created_at desc);
create index books_user_opened_idx on public.books (user_id, last_opened_at desc nulls last);
create index books_user_title_idx on public.books (user_id, lower(title));

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  color text not null default 'bronze' check (color in ('umber', 'bronze', 'forest', 'slate', 'wine', 'sand', 'midnight')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index collections_user_name_unique_idx on public.collections (user_id, lower(name));
create index collections_user_idx on public.collections (user_id, created_at desc);

create table public.collection_books (
  collection_id uuid not null references public.collections (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (collection_id, book_id)
);

create index collection_books_book_idx on public.collection_books (book_id);
create index collection_books_user_idx on public.collection_books (user_id);

create table public.reading_progress (
  book_id uuid primary key references public.books (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  current_page integer not null default 1 check (current_page >= 1),
  total_pages integer not null default 1 check (total_pages >= 1),
  percent_complete numeric(5, 2) not null default 0 check (percent_complete between 0 and 100),
  scroll_position numeric(6, 5) not null default 0 check (scroll_position between 0 and 1),
  last_read_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index reading_progress_user_read_idx on public.reading_progress (user_id, last_read_at desc);

create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  label text not null check (char_length(label) between 1 and 120),
  position numeric(6, 5) not null default 0 check (position between 0 and 1),
  color text not null default 'amber' check (color in ('amber', 'rose', 'sage', 'sky', 'violet')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bookmarks_book_page_idx on public.bookmarks (book_id, page_number);
create index bookmarks_user_created_idx on public.bookmarks (user_id, created_at desc);

create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  kind text not null check (kind in ('highlight', 'underline')),
  color text not null default 'amber' check (color in ('amber', 'rose', 'sage', 'sky', 'violet')),
  selected_text text not null check (char_length(selected_text) between 1 and 5000),
  rects jsonb not null default '[]'::jsonb check (jsonb_typeof(rects) = 'array'),
  note text not null default '' check (char_length(note) <= 5000),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index highlights_book_page_idx on public.highlights (book_id, page_number);
create index highlights_user_created_idx on public.highlights (user_id, created_at desc);
create index highlights_tags_idx on public.highlights using gin (tags);

create table public.annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  position jsonb not null default '{"x": 0.86, "y": 0.08}'::jsonb check (jsonb_typeof(position) = 'object'),
  content text not null check (char_length(content) between 1 and 5000),
  color text not null default 'amber' check (color in ('amber', 'rose', 'sage', 'sky', 'violet')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index annotations_book_page_idx on public.annotations (book_id, page_number);
create index annotations_user_created_idx on public.annotations (user_id, created_at desc);

create table public.notebooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  kind text not null default 'general' check (kind in ('general', 'book')),
  book_id uuid references public.books (id) on delete cascade,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'general' and book_id is null) or (kind = 'book' and book_id is not null))
);

create unique index notebooks_one_default_idx on public.notebooks (user_id) where is_default;
create unique index notebooks_one_per_book_idx on public.notebooks (book_id) where kind = 'book' and book_id is not null;
create index notebooks_user_idx on public.notebooks (user_id, created_at);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notebook_id uuid not null references public.notebooks (id) on delete cascade,
  book_id uuid references public.books (id) on delete set null,
  title text not null default 'Untitled note' check (char_length(title) between 1 and 300),
  content text not null default '' check (char_length(content) <= 100000),
  kind text not null default 'note' check (kind in ('note', 'quotation', 'highlight')),
  page_number integer check (page_number is null or page_number >= 1),
  tags text[] not null default '{}',
  source_highlight_id uuid references public.highlights (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notes_notebook_updated_idx on public.notes (notebook_id, updated_at desc);
create index notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index notes_book_idx on public.notes (book_id);
create index notes_tags_idx on public.notes using gin (tags);
create index notes_search_idx on public.notes using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, '')));

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 86400),
  start_page integer check (start_page is null or start_page >= 1),
  end_page integer check (end_page is null or end_page >= 1),
  pages_read integer not null default 0 check (pages_read >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);

create index reading_sessions_user_started_idx on public.reading_sessions (user_id, started_at desc);
create index reading_sessions_book_idx on public.reading_sessions (book_id);

create table public.reading_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_type text not null check (goal_type in ('daily_minutes', 'daily_pages', 'weekly_minutes')),
  target_value integer not null check (target_value between 1 and 100000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index reading_goals_one_active_per_type_idx on public.reading_goals (user_id, goal_type) where is_active;
create index reading_goals_user_idx on public.reading_goals (user_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (char_length(action) between 1 and 80),
  entity_type text not null check (char_length(entity_type) between 1 and 80),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Updated-at trigger
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'books', 'collections', 'reading_progress', 'bookmarks',
    'highlights', 'annotations', 'notebooks', 'notes', 'reading_sessions', 'reading_goals'
  ]
  loop
    execute format(
      'create trigger set_%s_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name,
      table_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Signup trigger: profile + default notebook
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := left(
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Reader'
    ),
    80
  );

  insert into public.profiles (id, display_name)
  values (new.id, v_name)
  on conflict (id) do nothing;

  insert into public.notebooks (user_id, name, description, kind, is_default)
  values (new.id, 'Research Notebook', 'Ideas, quotations and notes from your reading.', 'general', true)
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill users that existed before this migration ran.
insert into public.profiles (id, display_name)
select
  u.id,
  left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Reader'), 80)
from auth.users u
on conflict (id) do nothing;

insert into public.notebooks (user_id, name, description, kind, is_default)
select u.id, 'Research Notebook', 'Ideas, quotations and notes from your reading.', 'general', true
from auth.users u
where not exists (select 1 from public.notebooks n where n.user_id = u.id and n.is_default = true)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Transactional RPC: create book + progress + optional collection link + audit
-- ---------------------------------------------------------------------------

create or replace function public.create_book_with_progress(
  p_id uuid,
  p_title text,
  p_author text,
  p_description text,
  p_storage_path text,
  p_cover_path text,
  p_cover_color text,
  p_genre text,
  p_published_year integer,
  p_page_count integer,
  p_file_size bigint,
  p_collection_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_title text := trim(coalesce(p_title, ''));
  v_author text := trim(coalesce(p_author, ''));
  v_description text := trim(coalesce(p_description, ''));
  v_genre text := trim(coalesce(p_genre, ''));
  v_pages integer := greatest(coalesce(p_page_count, 1), 1);
  v_cover_path text := nullif(trim(coalesce(p_cover_path, '')), '');
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if char_length(v_title) < 1 or char_length(v_title) > 300 then
    raise exception 'Title must be between 1 and 300 characters' using errcode = '22023';
  end if;

  if p_storage_path is null or p_storage_path not like (v_user::text || '/%') then
    raise exception 'Invalid storage path' using errcode = '22023';
  end if;

  if p_file_size is null or p_file_size <= 0 then
    raise exception 'Invalid file size' using errcode = '22023';
  end if;

  insert into public.books (
    id, user_id, title, author, description, storage_path, cover_path, cover_color,
    genre, published_year, page_count, file_size
  )
  values (
    p_id, v_user, v_title, v_author, v_description, p_storage_path, v_cover_path, coalesce(p_cover_color, 'bronze'),
    v_genre, p_published_year, v_pages, p_file_size
  );

  insert into public.reading_progress (book_id, user_id, current_page, total_pages, percent_complete)
  values (p_id, v_user, 1, v_pages, 0);

  if p_collection_id is not null then
    if not exists (
      select 1 from public.collections c where c.id = p_collection_id and c.user_id = v_user
    ) then
      raise exception 'Collection not found' using errcode = 'P0002';
    end if;

    insert into public.collection_books (collection_id, book_id, user_id)
    values (p_collection_id, p_id, v_user)
    on conflict do nothing;
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, metadata)
  values (v_user, 'book.created', 'book', p_id, jsonb_build_object('title', v_title, 'pages', v_pages));

  return p_id;
end;
$$;

revoke all on function public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid) from public;
revoke all on function public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid) from anon;
grant execute on function public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Transactional RPC: reading heartbeat (progress + session + completion audit)
-- ---------------------------------------------------------------------------

create or replace function public.record_reading_heartbeat(
  p_book_id uuid,
  p_page integer,
  p_total_pages integer,
  p_seconds integer,
  p_position numeric default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_book public.books%rowtype;
  v_old_page integer;
  v_latest_session public.reading_sessions%rowtype;
  v_total integer;
  v_page integer;
  v_percent numeric(5, 2);
  v_seconds integer;
  v_position numeric(6, 5);
  v_status text;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_book
  from public.books
  where id = p_book_id and user_id = v_user
  for update;

  if not found then
    raise exception 'Book not found' using errcode = 'P0002';
  end if;

  select current_page into v_old_page
  from public.reading_progress
  where book_id = p_book_id and user_id = v_user;

  v_total := greatest(coalesce(p_total_pages, 0), coalesce(v_book.page_count, 0), 0);
  v_page := greatest(coalesce(p_page, 1), 1);

  if v_total > 0 then
    v_page := least(v_page, v_total);
    v_percent := round((v_page::numeric / v_total::numeric) * 100, 2);
  else
    v_total := v_page;
    v_percent := 0;
  end if;

  v_seconds := greatest(0, least(coalesce(p_seconds, 0), 120));
  v_position := greatest(0, least(coalesce(p_position, 0), 1));

  v_status := case
    when v_percent >= 100 then 'completed'
    when v_book.status = 'completed' then 'completed'
    else 'reading'
  end;

  update public.books
  set last_opened_at = now(),
      status = v_status,
      page_count = greatest(page_count, v_total)
  where id = p_book_id and user_id = v_user;

  insert into public.reading_progress (
    book_id, user_id, current_page, total_pages, percent_complete, scroll_position, last_read_at, finished_at
  )
  values (
    p_book_id, v_user, v_page, v_total, v_percent, v_position, now(),
    case when v_percent >= 100 then now() else null end
  )
  on conflict (book_id) do update
  set current_page = excluded.current_page,
      total_pages = excluded.total_pages,
      percent_complete = excluded.percent_complete,
      scroll_position = excluded.scroll_position,
      last_read_at = excluded.last_read_at,
      finished_at = case
        when excluded.percent_complete >= 100 then coalesce(public.reading_progress.finished_at, excluded.finished_at)
        else public.reading_progress.finished_at
      end;

  select * into v_latest_session
  from public.reading_sessions
  where user_id = v_user
    and book_id = p_book_id
    and ended_at is not null
    and ended_at >= now() - interval '5 minutes'
  order by ended_at desc
  limit 1
  for update;

  if found then
    update public.reading_sessions
    set ended_at = now(),
        duration_seconds = least(86400, duration_seconds + v_seconds),
        pages_read = pages_read + greatest(v_page - coalesce(end_page, v_page), 0),
        end_page = v_page
    where id = v_latest_session.id;
  elsif v_seconds > 0 or v_old_page is distinct from v_page then
    insert into public.reading_sessions (
      user_id, book_id, started_at, ended_at, duration_seconds, start_page, end_page, pages_read
    )
    values (
      v_user, p_book_id, now() - make_interval(secs => v_seconds), now(), v_seconds,
      coalesce(v_old_page, v_page), v_page, greatest(v_page - coalesce(v_old_page, v_page), 0)
    );
  end if;

  if v_percent >= 100 and v_book.status <> 'completed' then
    insert into public.audit_logs (user_id, action, entity_type, entity_id, metadata)
    values (v_user, 'book.completed', 'book', p_book_id, jsonb_build_object('title', v_book.title));
  end if;
end;
$$;

revoke all on function public.record_reading_heartbeat(uuid, integer, integer, integer, numeric) from public;
revoke all on function public.record_reading_heartbeat(uuid, integer, integer, integer, numeric) from anon;
grant execute on function public.record_reading_heartbeat(uuid, integer, integer, integer, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- Transactional RPC: delete book (cascade via FKs) and return storage paths
-- ---------------------------------------------------------------------------

create or replace function public.delete_book(p_book_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_book public.books%rowtype;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  delete from public.books
  where id = p_book_id and user_id = v_user
  returning * into v_book;

  if not found then
    raise exception 'Book not found' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, metadata)
  values (v_user, 'book.deleted', 'book', p_book_id, jsonb_build_object('title', v_book.title));

  return jsonb_build_object('storage_path', v_book.storage_path, 'cover_path', v_book.cover_path);
end;
$$;

revoke all on function public.delete_book(uuid) from public;
revoke all on function public.delete_book(uuid) from anon;
grant execute on function public.delete_book(uuid) to authenticated;

-- General audit helper for server-side actions that run with the user's JWT.
create or replace function public.log_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, metadata)
  values (
    v_user,
    left(coalesce(p_action, 'unknown'), 80),
    left(coalesce(p_entity_type, 'unknown'), 80),
    p_entity_id,
    case when jsonb_typeof(coalesce(p_metadata, '{}'::jsonb)) = 'object' then coalesce(p_metadata, '{}'::jsonb) else '{}'::jsonb end
  );
end;
$$;

revoke all on function public.log_audit(text, text, uuid, jsonb) from public;
revoke all on function public.log_audit(text, text, uuid, jsonb) from anon;
grant execute on function public.log_audit(text, text, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.collections enable row level security;
alter table public.collection_books enable row level security;
alter table public.reading_progress enable row level security;
alter table public.bookmarks enable row level security;
alter table public.highlights enable row level security;
alter table public.annotations enable row level security;
alter table public.notebooks enable row level security;
alter table public.notes enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.reading_goals enable row level security;
alter table public.audit_logs enable row level security;

-- profiles
create policy "profiles_select_own" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- books
create policy "books_select_own" on public.books for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "books_insert_own" on public.books for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "books_update_own" on public.books for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "books_delete_own" on public.books for delete to authenticated
  using ((select auth.uid()) = user_id);

-- collections
create policy "collections_select_own" on public.collections for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "collections_insert_own" on public.collections for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "collections_update_own" on public.collections for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "collections_delete_own" on public.collections for delete to authenticated
  using ((select auth.uid()) = user_id);

-- collection_books (ownership of the link, the collection and the book)
create policy "collection_books_select_own" on public.collection_books for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "collection_books_insert_own" on public.collection_books for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "collection_books_delete_own" on public.collection_books for delete to authenticated
  using ((select auth.uid()) = user_id);

-- reading_progress
create policy "reading_progress_select_own" on public.reading_progress for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "reading_progress_insert_own" on public.reading_progress for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "reading_progress_update_own" on public.reading_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "reading_progress_delete_own" on public.reading_progress for delete to authenticated
  using ((select auth.uid()) = user_id);

-- bookmarks
create policy "bookmarks_select_own" on public.bookmarks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "bookmarks_insert_own" on public.bookmarks for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "bookmarks_update_own" on public.bookmarks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "bookmarks_delete_own" on public.bookmarks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- highlights
create policy "highlights_select_own" on public.highlights for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "highlights_insert_own" on public.highlights for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "highlights_update_own" on public.highlights for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "highlights_delete_own" on public.highlights for delete to authenticated
  using ((select auth.uid()) = user_id);

-- annotations
create policy "annotations_select_own" on public.annotations for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "annotations_insert_own" on public.annotations for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "annotations_update_own" on public.annotations for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "annotations_delete_own" on public.annotations for delete to authenticated
  using ((select auth.uid()) = user_id);

-- notebooks
create policy "notebooks_select_own" on public.notebooks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notebooks_insert_own" on public.notebooks for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  );
create policy "notebooks_update_own" on public.notebooks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  );
create policy "notebooks_delete_own" on public.notebooks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- notes
create policy "notes_select_own" on public.notes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notes_insert_own" on public.notes for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.notebooks n where n.id = notebook_id and n.user_id = (select auth.uid()))
    and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  );
create policy "notes_update_own" on public.notes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.notebooks n where n.id = notebook_id and n.user_id = (select auth.uid()))
    and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  );
create policy "notes_delete_own" on public.notes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- reading_sessions
create policy "reading_sessions_select_own" on public.reading_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "reading_sessions_insert_own" on public.reading_sessions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "reading_sessions_update_own" on public.reading_sessions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "reading_sessions_delete_own" on public.reading_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- reading_goals
create policy "reading_goals_select_own" on public.reading_goals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "reading_goals_insert_own" on public.reading_goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "reading_goals_update_own" on public.reading_goals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "reading_goals_delete_own" on public.reading_goals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- audit_logs (append-only via RPC; users read only their own rows)
create policy "audit_logs_select_own" on public.audit_logs for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Private storage bucket and policies
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', false, 52428800, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "library_books_select_own" on storage.objects;
drop policy if exists "library_books_insert_own" on storage.objects;
drop policy if exists "library_books_update_own" on storage.objects;
drop policy if exists "library_books_delete_own" on storage.objects;

create policy "library_books_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "library_books_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "library_books_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "library_books_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);
