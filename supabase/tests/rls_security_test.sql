-- LIBRARY Row Level Security and storage policy verification.
--
-- Run this whole file as a single transaction in the Supabase SQL Editor or
-- with psql as the database owner (postgres). It creates two independent test
-- users, seeds data, switches to the `authenticated` / `anon` roles with JWTs,
-- asserts isolation, and ROLLS EVERYTHING BACK at the end.
--
-- A failure raises an exception and aborts the transaction.

begin;

-- ---------------------------------------------------------------------------
-- Two independent accounts and their data (seeded as table owner).
-- ---------------------------------------------------------------------------

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'authenticated', 'authenticated', 'alice-rls-test@example.invalid', 'not-used', now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Alice"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'authenticated', 'authenticated', 'bob-rls-test@example.invalid', 'not-used', now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Bob"}', now(), now())
on conflict (id) do nothing;

insert into public.books (id, user_id, title, storage_path, file_size, page_count, file_checksum)
values
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Alice Book',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.pdf', 1000, 10, repeat('a', 64)),
  ('b1111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Bob Book',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/b1111111-1111-4111-8111-111111111111.pdf', 1000, 10, repeat('b', 64));

insert into public.collections (id, user_id, name, description)
values
  ('a2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Alice Shelf', 'Private');

insert into public.bookmarks (id, user_id, book_id, page_number, title)
values
  ('a3333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'a1111111-1111-4111-8111-111111111111', 2, 'Alice bookmark'),
  ('b3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'b1111111-1111-4111-8111-111111111111', 3, 'Bob secret bookmark');

insert into public.highlights (id, user_id, book_id, page_number, kind, color, selected_text, position_data)
values
  ('b4444444-4444-4444-8444-444444444444', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'b1111111-1111-4111-8111-111111111111', 1, 'highlight', 'amber', 'Bob private highlight', '[]'::jsonb);

insert into public.annotations (id, user_id, book_id, page_number, content, position_data)
values
  ('b5555555-5555-4555-8555-555555555555', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'b1111111-1111-4111-8111-111111111111', 1, 'Bob private annotation', '{"x":0.5,"y":0.5}'::jsonb);

-- Both users have a default notebook from the signup trigger.
insert into public.notes (id, user_id, notebook_id, title, content)
select 'b6666666-6666-4666-8666-666666666666', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', n.id,
       'Bob secret note', 'Top secret note body'
from public.notebooks n
where n.user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
limit 1;

insert into public.audit_logs (user_id, action, resource_type, metadata)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'test.alice_event', 'test', '{}'::jsonb),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'test.bob_event', 'test', '{}'::jsonb);

insert into public.rate_limits (key, hits, expires_at)
values ('test:existing', 1, now() + interval '1 hour');

-- ---------------------------------------------------------------------------
-- Anonymous visitor: sees nothing.
-- ---------------------------------------------------------------------------

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  if (select count(*) from public.books) <> 0 then
    raise exception 'RLS_FAIL: anon can read books';
  end if;
  if (select count(*) from public.notes) <> 0 then
    raise exception 'RLS_FAIL: anon can read notes';
  end if;
  if (select count(*) from public.profiles) <> 0 then
    raise exception 'RLS_FAIL: anon can read profiles';
  end if;
  begin
    perform count(*) from public.rate_limits;
    raise exception 'RLS_FAIL: anon can read rate_limits';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- Alice (authenticated): only her own data.
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

do $$
declare
  v_rows integer;
  v_alice uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_bob uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_bob_book uuid := 'b1111111-1111-4111-8111-111111111111';
  v_bob_highlight uuid := 'b4444444-4444-4444-8444-444444444444';
begin
  -- Read isolation across every table.
  if (select count(*) from public.books) <> 1 then raise exception 'RLS_FAIL: Alice sees wrong number of books'; end if;
  if exists (select 1 from public.books where user_id = v_bob) then raise exception 'RLS_FAIL: Alice can read Bob book'; end if;
  if (select count(*) from public.bookmarks where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob bookmarks'; end if;
  if (select count(*) from public.highlights where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob highlights'; end if;
  if (select count(*) from public.annotations where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob annotations'; end if;
  if (select count(*) from public.notes where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob notes'; end if;
  if (select count(*) from public.notebooks where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob notebooks'; end if;
  if (select count(*) from public.collections where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob collections'; end if;
  if (select count(*) from public.audit_logs where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob audit logs'; end if;
  if (select count(*) from public.profiles where id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob profile'; end if;
  if (select count(*) from public.reading_progress where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob progress'; end if;
  if (select count(*) from public.reading_sessions where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob sessions'; end if;
  if (select count(*) from public.reading_goals where user_id = v_bob) <> 0 then raise exception 'RLS_FAIL: Alice reads Bob goals'; end if;

  -- Update and delete of another user's row affect nothing.
  update public.books set title = 'hacked' where id = v_bob_book;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'RLS_FAIL: Alice updated Bob book'; end if;

  delete from public.notes where user_id = v_bob;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'RLS_FAIL: Alice deleted Bob notes'; end if;

  delete from public.bookmarks where id = 'b3333333-3333-4333-8333-333333333333';
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'RLS_FAIL: Alice deleted Bob bookmark'; end if;

  -- Cannot insert records that belong to another user.
  begin
    insert into public.books (user_id, title, storage_path, file_size, page_count)
    values (v_bob, 'Forged', v_bob || '/forged.pdf', 10, 1);
    raise exception 'RLS_FAIL: Alice inserted a book for Bob';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.bookmarks (user_id, book_id, page_number, title)
    values (v_bob, v_bob_book, 1, 'Forged');
    raise exception 'RLS_FAIL: Alice inserted a bookmark for Bob';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.audit_logs (user_id, action, resource_type)
    values (v_alice, 'forged.audit', 'test');
    raise exception 'RLS_FAIL: authenticated user inserted an audit log';
  exception when insufficient_privilege then null;
  end;

  -- Cannot point storage paths outside her own folder.
  begin
    insert into public.books (user_id, title, storage_path, file_size, page_count)
    values (v_alice, 'Escape', v_bob || '/escape.pdf', 10, 1);
    raise exception 'RLS_FAIL: Alice inserted a book with Bob storage path';
  exception when insufficient_privilege then null;
  end;

  -- Cannot attach another user's book to her collection.
  begin
    insert into public.collection_books (collection_id, book_id, user_id)
    values ('a2222222-2222-4222-8222-222222222222', v_bob_book, v_alice);
    raise exception 'RLS_FAIL: Alice linked Bob book into her collection';
  exception when insufficient_privilege then null;
  end;

  -- Cannot attach a highlight she does not own to a note.
  begin
    insert into public.notes (user_id, notebook_id, title, source_highlight_id)
    select v_alice, id, 'Stolen highlight', v_bob_highlight
    from public.notebooks where user_id = v_alice limit 1;
    raise exception 'RLS_FAIL: Alice referenced Bob highlight in a note';
  exception when insufficient_privilege then null;
  end;

  -- Audit records cannot be modified or removed.
  update public.audit_logs set action = 'tampered';
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'RLS_FAIL: Alice updated audit logs'; end if;

  begin
    delete from public.audit_logs;
    raise exception 'RLS_FAIL: Alice deleted audit logs';
  exception when insufficient_privilege then null;
  end;

  -- Alice can still create her own valid records.
  insert into public.collections (user_id, name) values (v_alice, 'Alice Second Shelf');
  insert into public.collection_books (collection_id, book_id, user_id)
  values ('a2222222-2222-4222-8222-222222222222', 'a1111111-1111-4111-8111-111111111111', v_alice);
  insert into public.bookmarks (user_id, book_id, page_number, title)
  values (v_alice, 'a1111111-1111-4111-8111-111111111111', 4, 'Alice own bookmark');

  -- Rate-limit table is not directly readable or writable.
  begin
    perform count(*) from public.rate_limits;
    raise exception 'RLS_FAIL: authenticated user can read rate_limits';
  exception when insufficient_privilege then null;
  end;

  -- Privileged RPCs reject calls for another user's book.
  begin
    perform public.delete_book(v_bob_book);
    raise exception 'RLS_FAIL: Alice deleted Bob book through RPC';
  exception when others then
    if sqlerrm not like '%Book not found%' then raise; end if;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Bob (authenticated): can read his own data, not Alice's.
-- ---------------------------------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);

do $$
begin
  if (select count(*) from public.books) <> 1 then raise exception 'RLS_FAIL: Bob sees wrong number of books'; end if;
  if exists (select 1 from public.books where id = 'a1111111-1111-4111-8111-111111111111') then
    raise exception 'RLS_FAIL: Bob can read Alice book';
  end if;
  if (select count(*) from public.notes where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 0 then
    raise exception 'RLS_FAIL: Bob reads Alice notes';
  end if;
  if (select count(*) from public.audit_logs where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 0 then
    raise exception 'RLS_FAIL: Bob reads Alice audit logs';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Storage policy definitions exist and buckets are private.
-- ---------------------------------------------------------------------------

reset role;

do $$
declare
  v_policies integer;
begin
  if (select public from storage.buckets where id = 'library-books') is distinct from false then
    raise exception 'SECURITY_FAIL: library-books bucket is missing or public';
  end if;
  if (select public from storage.buckets where id = 'library-covers') is distinct from false then
    raise exception 'SECURITY_FAIL: library-covers bucket is missing or public';
  end if;
  if exists (
    select 1 from storage.buckets
    where id in ('library-books', 'library-covers') and public = true
  ) then
    raise exception 'SECURITY_FAIL: a library bucket is public';
  end if;
  select count(*) into v_policies
  from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and policyname in (
      'library_books_select_own', 'library_books_insert_own', 'library_books_delete_own',
      'library_covers_select_own', 'library_covers_insert_own', 'library_covers_delete_own'
    );
  if v_policies <> 6 then
    raise exception 'SECURITY_FAIL: expected 6 storage policies, found %', v_policies;
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname in ('library_books_update_own', 'library_covers_update_own')
  ) then
    raise exception 'SECURITY_FAIL: storage overwrite policy must not exist';
  end if;
end $$;

-- Roll back all test data.
rollback;
