-- LIBRARY security hardening and schema alignment
-- Run after 20261216000001_initial_schema.sql.
--
-- 1. Align column names/fields with the backend contract.
-- 2. Add persistent, shared rate limiting.
-- 3. Add pre-authentication security audit events.
-- 4. Replace transactional functions with hardened versions.
-- 5. Tighten Row Level Security.
-- 6. Create private PDF and cover buckets with per-user isolation.

-- ---------------------------------------------------------------------------
-- 1. Schema alignment
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists avatar_path text,
  add column if not exists preferences jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_path_len') then
    alter table public.profiles
      add constraint profiles_avatar_path_len check (avatar_path is null or char_length(avatar_path) <= 400);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_preferences_object') then
    alter table public.profiles
      add constraint profiles_preferences_object check (jsonb_typeof(preferences) = 'object');
  end if;
end;
$$;

alter table public.books
  add column if not exists file_checksum text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'books_file_checksum_format') then
    alter table public.books
      add constraint books_file_checksum_format check (file_checksum is null or file_checksum ~ '^[a-f0-9]{64}$');
  end if;
end;
$$;

create unique index if not exists books_user_checksum_unique_idx
  on public.books (user_id, file_checksum)
  where file_checksum is not null;

alter table public.bookmarks rename column label to title;
alter table public.bookmarks
  add column if not exists note text not null default '';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookmarks_note_len') then
    alter table public.bookmarks
      add constraint bookmarks_note_len check (char_length(note) <= 2000);
  end if;
end;
$$;

alter table public.highlights rename column rects to position_data;
alter table public.highlights drop constraint if exists highlights_position_data_check;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'highlights_position_data_array') then
    alter table public.highlights
      add constraint highlights_position_data_array
      check (jsonb_typeof(position_data) = 'array' and jsonb_array_length(position_data) <= 300);
  end if;
end;
$$;

alter table public.annotations rename column position to position_data;

alter table public.notebooks rename column name to title;

alter table public.notes rename column page_number to page_reference;

alter table public.audit_logs rename column entity_type to resource_type;
alter table public.audit_logs rename column entity_id to resource_id;
alter table public.audit_logs alter column user_id drop not null;

-- ---------------------------------------------------------------------------
-- 2. Persistent shared rate limits
-- ---------------------------------------------------------------------------

create table if not exists public.rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  hits integer not null default 0 check (hits >= 0),
  expires_at timestamptz not null
);

create index if not exists rate_limits_expires_idx on public.rate_limits (expires_at);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;

-- Atomically counts one hit for a key inside a fixed window.
-- Returns { allowed: boolean, remaining: integer, reset_at: timestamptz }.
create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_key text := left(coalesce(p_key, ''), 200);
  v_limit integer := greatest(1, least(coalesce(p_limit, 1), 100000));
  v_window integer := greatest(1, least(coalesce(p_window_seconds, 60), 2678400));
  v_row public.rate_limits%rowtype;
begin
  if v_key = '' then
    raise exception 'Rate limit key is required' using errcode = '22023';
  end if;

  -- Opportunistic cleanup keeps the table small on the free tier.
  delete from public.rate_limits
  where key in (
    select key from public.rate_limits where expires_at < v_now limit 100
  );

  insert into public.rate_limits as rl (key, window_started_at, hits, expires_at)
  values (v_key, v_now, 1, v_now + make_interval(secs => v_window))
  on conflict (key) do update
  set hits = case when rl.expires_at <= v_now then 1 else rl.hits + 1 end,
      window_started_at = case when rl.expires_at <= v_now then v_now else rl.window_started_at end,
      expires_at = case when rl.expires_at <= v_now then v_now + make_interval(secs => v_window) else rl.expires_at end
  returning * into v_row;

  return jsonb_build_object(
    'allowed', v_row.hits <= v_limit,
    'remaining', greatest(0, v_limit - v_row.hits),
    'reset_at', v_row.expires_at
  );
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public;
grant execute on function public.consume_rate_limit(text, integer, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Security audit helpers
-- ---------------------------------------------------------------------------

-- Authenticated audit event. The user id always comes from the verified JWT.
drop function if exists public.log_audit(text, text, uuid, jsonb);
create or replace function public.log_audit(
  p_action text,
  p_resource_type text,
  p_resource_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_meta jsonb := coalesce(p_metadata, '{}'::jsonb);
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(v_meta) <> 'object' or pg_column_size(v_meta) > 4096 then
    v_meta := '{}'::jsonb;
  end if;

  insert into public.audit_logs (user_id, action, resource_type, resource_id, metadata)
  values (
    v_user,
    left(coalesce(p_action, 'unknown'), 80),
    left(coalesce(p_resource_type, 'unknown'), 80),
    p_resource_id,
    v_meta
  );
end;
$$;

revoke all on function public.log_audit(text, text, uuid, jsonb) from public;
revoke all on function public.log_audit(text, text, uuid, jsonb) from anon;
grant execute on function public.log_audit(text, text, uuid, jsonb) to authenticated;

-- Pre-authentication security event (failed login, rate limit block, etc.).
-- user_id stays null so no account data is stored for anonymous events.
create or replace function public.log_security_event(
  p_action text,
  p_resource_type text default 'security',
  p_resource_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(p_metadata, '{}'::jsonb);
begin
  if jsonb_typeof(v_meta) <> 'object' or pg_column_size(v_meta) > 2048 then
    v_meta := '{}'::jsonb;
  end if;

  insert into public.audit_logs (user_id, action, resource_type, resource_id, metadata)
  values (
    null,
    left(coalesce(p_action, 'security.event'), 80),
    left(coalesce(p_resource_type, 'security'), 80),
    p_resource_id,
    v_meta
  );
end;
$$;

revoke all on function public.log_security_event(text, text, uuid, jsonb) from public;
grant execute on function public.log_security_event(text, text, uuid, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Hardened transactional functions
-- ---------------------------------------------------------------------------

drop function if exists public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid);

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
  p_collection_id uuid default null,
  p_file_checksum text default null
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
  v_checksum text := nullif(trim(coalesce(p_file_checksum, '')), '');
  v_prefix text := v_user::text || '/';
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if char_length(v_title) < 1 or char_length(v_title) > 300 then
    raise exception 'Title must be between 1 and 300 characters' using errcode = '22023';
  end if;

  if p_storage_path is null or left(p_storage_path, char_length(v_prefix)) <> v_prefix then
    raise exception 'Invalid storage path' using errcode = '22023';
  end if;

  if v_cover_path is not null and left(v_cover_path, char_length(v_prefix)) <> v_prefix then
    raise exception 'Invalid cover path' using errcode = '22023';
  end if;

  if p_file_size is null or p_file_size <= 0 then
    raise exception 'Invalid file size' using errcode = '22023';
  end if;

  if v_checksum is not null and v_checksum !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid file checksum' using errcode = '22023';
  end if;

  insert into public.books (
    id, user_id, title, author, description, storage_path, cover_path, cover_color,
    genre, published_year, page_count, file_size, file_checksum
  )
  values (
    p_id, v_user, v_title, v_author, v_description, p_storage_path, v_cover_path, coalesce(p_cover_color, 'bronze'),
    v_genre, p_published_year, v_pages, p_file_size, v_checksum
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

  insert into public.audit_logs (user_id, action, resource_type, resource_id, metadata)
  values (v_user, 'book.created', 'book', p_id, jsonb_build_object('pages', v_pages));

  return p_id;
end;
$$;

revoke all on function public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid, text) from public;
revoke all on function public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid, text) from anon;
grant execute on function public.create_book_with_progress(uuid, text, text, text, text, text, text, text, integer, integer, bigint, uuid, text) to authenticated;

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
    insert into public.audit_logs (user_id, action, resource_type, resource_id, metadata)
    values (v_user, 'book.completed', 'book', p_book_id, jsonb_build_object('pages', v_total));
  end if;
end;
$$;

revoke all on function public.record_reading_heartbeat(uuid, integer, integer, integer, numeric) from public;
revoke all on function public.record_reading_heartbeat(uuid, integer, integer, integer, numeric) from anon;
grant execute on function public.record_reading_heartbeat(uuid, integer, integer, integer, numeric) to authenticated;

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

  insert into public.audit_logs (user_id, action, resource_type, resource_id, metadata)
  values (v_user, 'book.deleted', 'book', p_book_id, '{}'::jsonb);

  return jsonb_build_object('storage_path', v_book.storage_path, 'cover_path', v_book.cover_path);
end;
$$;

revoke all on function public.delete_book(uuid) from public;
revoke all on function public.delete_book(uuid) from anon;
grant execute on function public.delete_book(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Row Level Security hardening
-- ---------------------------------------------------------------------------

-- profiles: allow the owner to delete the profile row.
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles for delete to authenticated
  using ((select auth.uid()) = id);

-- books: storage paths must stay inside the caller's folder.
drop policy if exists "books_insert_own" on public.books;
drop policy if exists "books_update_own" on public.books;
create policy "books_insert_own" on public.books for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and left(storage_path, char_length((select auth.uid())::text) + 1) = (select auth.uid())::text || '/'
    and (cover_path is null or left(cover_path, char_length((select auth.uid())::text) + 1) = (select auth.uid())::text || '/')
  );
create policy "books_update_own" on public.books for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and left(storage_path, char_length((select auth.uid())::text) + 1) = (select auth.uid())::text || '/'
    and (cover_path is null or left(cover_path, char_length((select auth.uid())::text) + 1) = (select auth.uid())::text || '/')
  );

-- collection_books: verify ownership of both linked rows on read, insert and delete.
drop policy if exists "collection_books_select_own" on public.collection_books;
drop policy if exists "collection_books_insert_own" on public.collection_books;
drop policy if exists "collection_books_delete_own" on public.collection_books;
create policy "collection_books_select_own" on public.collection_books for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "collection_books_insert_own" on public.collection_books for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
create policy "collection_books_delete_own" on public.collection_books for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );

-- notes: the source highlight, when present, must also belong to the caller.
drop policy if exists "notes_insert_own" on public.notes;
drop policy if exists "notes_update_own" on public.notes;
create policy "notes_insert_own" on public.notes for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.notebooks n where n.id = notebook_id and n.user_id = (select auth.uid()))
    and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
    and (source_highlight_id is null or exists (select 1 from public.highlights h where h.id = source_highlight_id and h.user_id = (select auth.uid())))
  );
create policy "notes_update_own" on public.notes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.notebooks n where n.id = notebook_id and n.user_id = (select auth.uid()))
    and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
    and (source_highlight_id is null or exists (select 1 from public.highlights h where h.id = source_highlight_id and h.user_id = (select auth.uid())))
  );

-- audit_logs: append-only for ordinary users. No insert, update or delete policy exists.
-- Rows are written only by security-definer functions. Explicit privileges are revoked.
revoke insert, update, delete, truncate on table public.audit_logs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Private storage buckets and policies
-- ---------------------------------------------------------------------------

-- PDF bucket: PDF files only, 50 MB object limit, private.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library-books', 'library-books', false, 52428800, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Cover bucket: small generated raster images only, 5 MB object limit, private.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library-covers', 'library-covers', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Remove the legacy bucket policies. The old 'books' bucket is no longer used by the app.
drop policy if exists "library_books_select_own" on storage.objects;
drop policy if exists "library_books_insert_own" on storage.objects;
drop policy if exists "library_books_update_own" on storage.objects;
drop policy if exists "library_books_delete_own" on storage.objects;
drop policy if exists "library_covers_select_own" on storage.objects;
drop policy if exists "library_covers_insert_own" on storage.objects;
drop policy if exists "library_covers_update_own" on storage.objects;
drop policy if exists "library_covers_delete_own" on storage.objects;

-- PDF objects: path must be {user_id}/{book_id}.pdf and start with the caller's id.
create policy "library_books_select_own" on storage.objects for select to authenticated
  using (
    bucket_id = 'library-books'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
  );

create policy "library_books_insert_own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'library-books'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
  );

create policy "library_books_delete_own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'library-books'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
  );

-- Cover objects: path must be {user_id}/{book_id}.cover.jpg.
create policy "library_covers_select_own" on storage.objects for select to authenticated
  using (
    bucket_id = 'library-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.cover\.jpg$'
  );

create policy "library_covers_insert_own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'library-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.cover\.jpg$'
  );

create policy "library_covers_delete_own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'library-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.cover\.jpg$'
  );

-- No UPDATE policies exist on either bucket, so an object cannot be replaced in place.
