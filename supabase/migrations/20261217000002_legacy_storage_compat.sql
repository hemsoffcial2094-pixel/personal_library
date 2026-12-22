-- LIBRARY legacy storage compatibility
-- Run after 20261216000001_initial_schema.sql and 20261217000001_security_hardening.sql.
--
-- Existing projects used the private `books` bucket. The hardening migration
-- creates the new `library-books` and `library-covers` buckets and keeps the
-- old bucket intact. This migration lets owners read and delete only their own
-- legacy PDF and cover objects, so existing books still open after the merge.
-- New uploads always use `library-books` and `library-covers`.
--
-- This script does not drop, rename or replace the legacy bucket or its files.

drop policy if exists "books_legacy_select_own" on storage.objects;
drop policy if exists "books_legacy_delete_own" on storage.objects;

create policy "books_legacy_select_own" on storage.objects for select to authenticated
  using (
    bucket_id = 'books'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|cover\.jpg)$'
  );

create policy "books_legacy_delete_own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'books'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|cover\.jpg)$'
  );
