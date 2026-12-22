# LIBRARY — Backup and Recovery

## Important: free-tier reality

The Supabase **Free** plan does **not** include automated backups or point-in-time
recovery. Free projects also pause after about 7 days without activity. **This
application does not perform automatic backups.** Everything below is a manual
procedure you run on a schedule you own (for example a monthly reminder).

Paid Supabase plans may add scheduled backups; check your plan before relying on them.

## What must be backed up

1. **PostgreSQL data** — all `public` tables, plus the `auth.users` rows that own them.
2. **Storage objects** — every PDF and cover in `library-books` and `library-covers`,
   plus any older files left in the legacy `books` bucket.
3. **Configuration** — environment variable names (never commit secret values), Auth
   URL settings, and the SQL migrations in `supabase/migrations/`.

## 1. Database export

Use the Supabase CLI with a database connection string (Dashboard → Connect → Session pooler
or direct connection; the database password is required):

```bash
# Schema + data of application tables (public)
supabase db dump --db-url "$SUPABASE_DB_URL" -f backups/schema.sql

# Data export (includes public tables; add auth schema if you need to recreate logins)
supabase db dump --db-url "$SUPABASE_DB_URL" --data-only -f backups/data.sql

# Roles and grants needed on restore
supabase db dump --db-url "$SUPABASE_DB_URL" --role-only -f backups/roles.sql
```

Alternatively, use `pg_dump` directly:

```bash
pg_dump "$SUPABASE_DB_URL" --schema=public --format=custom --file=backups/library-public.dump
```

Store backups outside the project folder (encrypted disk or private cloud storage).
Backups contain personal data — treat them as confidential.

## 2. Storage inventory export

Run `supabase/tests/storage_inventory.sql` in the SQL Editor and save the result as CSV:

```sql
select bucket_id, name, owner_id,
       coalesce((metadata ->> 'size')::bigint, 0) as size_bytes,
       (metadata ->> 'mimetype') as mime_type,
       created_at, updated_at
from storage.objects
where bucket_id in ('library-books', 'library-covers', 'books')
order by bucket_id, name;
```

This gives the expected object list (paths, sizes, owners) you can compare after a restore.

### Downloading storage objects (binary backup)

The app only issues short-lived signed URLs, so for a complete offline backup download
each object while signed in as its owner, or use the Supabase Dashboard → Storage →
download, or a server-side script using the service role key kept outside the repo.
Never place the service role key in client code or commits.

## 3. Per-user data export

Signed-in users can download their own backup at any time from **Settings → Download full
backup (JSON)** (`GET /api/export`), or export a notebook as Markdown. The JSON export
contains all rows owned by that user and 1-hour signed links to their PDFs and covers.
Those links expire — download the PDFs separately if you need a permanent archive.

## 4. Restore procedure

1. Create a new Supabase project.
2. Apply migrations in order with the SQL Editor or `supabase db push`:
   - `20261216000001_initial_schema.sql`
   - `20261217000001_security_hardening.sql`
   - `20261217000002_legacy_storage_compat.sql`
3. Restore data from the dump (`psql "$NEW_DB_URL" -f backups/data.sql` or
   `pg_restore`). If auth users are included in the backup, restore the `auth` schema
   rows too; otherwise application rows will fail their `auth.users` foreign keys.
   If you use the Supabase CLI dump without auth data, recreate users through Auth or
   export `auth.users` separately before restoring.
4. Create buckets if missing: the hardening migration creates `library-books` and
   `library-covers` with their policies. Re-upload storage objects to the same paths
   (`{user_id}/{book_id}.pdf` and `{user_id}/{book_id}.cover.jpg`) so
   `books.storage_path` / `cover_path` still resolve.
5. Update `.env.local` / hosting environment variables for the new project
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL`) and update Auth URL Configuration
   (Site URL + `/auth/callback`).
6. Run the verification steps below before pointing users at the restored project.

## 5. Periodic backup verification

Run at least monthly, and after every migration:

- [ ] Export succeeds without errors and the files are non-empty.
- [ ] Restore into a **separate** Supabase project (never test restores over production).
- [ ] Row counts match: `profiles`, `books`, `collections`, `collection_books`,
      `reading_progress`, `bookmarks`, `highlights`, `annotations`, `notebooks`, `notes`,
      `reading_sessions`, `reading_goals`. Compare with:
      ```sql
      select relname, n_live_tup from pg_stat_user_tables
      where schemaname = 'public' order by relname;
      ```
- [ ] Storage inventory row count and total size match the saved CSV.
- [ ] Run `supabase/tests/rls_security_test.sql` on the restored project — it must
      complete with `ROLLBACK` and no exception.
- [ ] Sign in with a test account, open a book (signed URL works), and check a note.
- [ ] Record the date, backup location and result in your operations log.

## 6. Recovery objectives (manual)

| Item | Target |
| --- | --- |
| Backup frequency | Monthly (or before deployments/migrations) |
| Retention | At least 2 copies in different locations |
| Restore test | Monthly into a scratch project |
| RPO (data loss window) | Time since last manual backup |
| RTO | Time to recreate project, restore dump and re-upload storage |

Keep this document accurate if you move to a paid plan with managed backups.
