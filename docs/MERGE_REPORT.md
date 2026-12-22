# LIBRARY — Frontend + Supabase Merge Report

Date: 2026-12-17

## 1. Project audit

- **Workspace project (`library/`)**: the preferred original UI (landing page, dark
  theme, dashboard, sidebar, reader, notes, collections, settings) plus the newer
  backend: server actions, rate limits, audit logs, private buckets, tests and docs.
  It is the primary base because it preserves the original design and has the complete
  backend.
- **Connected snapshot (`library-supabase-connected (1).zip`)**: the same UI and
  component structure, with browser-side Supabase auth calls, the legacy single
  `books` bucket and an `.env.local` that connects to the existing Supabase project.
  It lacks the later security hardening, schema-alignment migration and private bucket
  split.
- **Backend archive (`library-backend.zip`)**: contains the server code, API routes,
  migrations, shared types, tests and docs from the workspace project. No extra code
  needed to be merged from it.
- **Supabase project (probed with the public key only)**:
  - Auth: email provider enabled, signup enabled, email confirmation required
    (`mailer_autoconfirm = false`).
  - Database: initial tables exist. Hardening changes are **not applied**:
    `books.file_checksum`, `audit_logs.resource_type`, `notebooks.title` and
    `rate_limits` are missing.
  - Storage: bucket metadata is not visible to the public key. Existing data must be
    checked in the dashboard or with SQL.
- **UI comparison**: homepage, `globals.css`, reader, bookshelf and all UI primitives
  are identical in both copies. Differences are only auth/upload/settings integration
  and backend hardening. No visual component was replaced.

## 2. Merge decision

Keep the workspace UI and backend as the single app. Reuse the existing `.env.local`
(it is gitignored and contains only public Supabase values). Do not overwrite files
from the older snapshot, because that would remove the server-side auth hardening,
private bucket split and input validation. Add backward compatibility for the legacy
`books` bucket so existing uploaded files keep working.

## 3. Completed integrations

- Supabase Auth through server actions (register, confirm callback, login, logout,
  reset, password change) with the existing project URL and publishable key.
- Session refresh and protected routes through `src/proxy.ts`.
- Books, reading progress, bookmarks, highlights, annotations, notebooks, notes,
  collections, statistics and exports through server queries using RLS.
- PDF upload through signed upload URLs, server-side byte validation, checksum
  duplicate check and cleanup.
- Legacy storage compatibility: PDF/cover signing, full export, book deletion and
  account deletion fall back to the legacy `books` bucket when needed.

## 4. Database changes and migrations

- `supabase/migrations/20261216000001_initial_schema.sql` — already present in the
  existing project (do not rerun).
- `supabase/migrations/20261217000001_security_hardening.sql` — **must be applied**.
  Adds schema alignment (renames/adds columns), `rate_limits`, audit hardening,
  hardened RPCs, tighter RLS and the private `library-books` / `library-covers` buckets.
- `supabase/migrations/20261217000002_legacy_storage_compat.sql` — **must be applied**.
  Adds owner-only read/delete policies for existing files in the legacy `books`
  bucket. It does not drop, rename or replace the bucket or files.
- Run order for this project: `20261217000001`, then `20261217000002`.
- After applying, run `supabase/tests/rls_security_test.sql` in the SQL Editor. It
  must finish with `ROLLBACK` and no error.

## 5. Environment variables

Required (already present in the copied `.env.local`):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`NEXT_PUBLIC_SITE_URL`.

Optional: `MAX_UPLOAD_MB`, `SIGNED_URL_TTL_SECONDS`, Sentry variables and contact
details (see `.env.example`). Account deletion needs server-only
`SUPABASE_SECRET_KEY`; it is not in the provided `.env.local`, so deletion stays
disabled until it is added in Vercel/local env. Never commit `.env.local`.

## 6. Files created, modified and removed

Created:
- `src/server/storage/access.ts` — signed URL fallback helpers, missing-bucket check.
- `supabase/migrations/20261217000002_legacy_storage_compat.sql`.
- `src/app/robots.ts`, `src/app/opengraph-image.tsx` (previous QA pass).
- `tests/e2e/release.spec.ts`, `docs/QA_RELEASE_REPORT.md` (previous QA pass).
- `docs/MERGE_REPORT.md` (this file).

Modified:
- `src/lib/storage.ts` — legacy bucket constant.
- `src/server/reader/queries.ts` — PDF signing fallback.
- `src/server/books/queries.ts` — cover signing fallback.
- `src/server/account/export.ts` — export signing fallback.
- `src/server/actions/books.ts` — delete legacy objects too.
- `src/server/actions/account.ts` — delete legacy bucket objects, skip if bucket absent.
- `supabase/tests/storage_inventory.sql` — include legacy bucket.
- `tests/unit/database-policy.test.ts` — assert legacy policies and no legacy insert.
- `README.md`, `docs/API.md`, `docs/BACKUP_RECOVERY.md`, `docs/SECURITY_AUDIT.md`.

Removed: none from the app. Temporary extraction folders in the OS temp directory
are cleaned up.

## 7. Testing results

Executed with the connected `.env.local`:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass |
| `npx eslint .` | Pass, 0 errors, 6 React Hook Form compiler warnings |
| `npx vitest run` | Pass, 65 tests |
| `npm run build` | Pass (uses `.env.local`) |
| `npx playwright test` | Pass, 28 tests (public pages, auth pages, redirects with `next`, headers, robots, responsive 360–1440 px) |

Live configuration verified:
- Supabase project answers with the provided public key.
- Protected routes now redirect to `/login?next=...` (configured state), not the setup
  notice.
- Auth pages render the real sign-in and registration forms without console errors.

Not yet verified live (blocked by the missing database migration and email inbox):
registration with email confirmation, login, onboarding, PDF upload/read, progress,
bookmarks, highlights, notes, collections, statistics, exports, account deletion.
The live probe showed the project still has the initial schema, so these flows will
fail until the migrations are applied. No test result is claimed for them.

## 8. Remaining issues

1. Apply `20261217000001_security_hardening.sql` and
   `20261217000002_legacy_storage_compat.sql` in the Supabase SQL Editor, then run
   `supabase/tests/rls_security_test.sql`.
2. Email confirmation is required by the project. Live registration testing needs
   access to a test inbox, or a test user created in the Supabase Dashboard.
3. `SUPABASE_SECRET_KEY` is missing, so account deletion cannot be tested yet.
4. Existing files in the legacy `books` bucket should be checked with
   `supabase/tests/storage_inventory.sql`. The app can read, export and delete them,
   but they are not physically moved to the new buckets.
5. CSP still allows `'unsafe-inline'` (documented low finding).

## 9. Run locally

```bash
cd D:\hemalah\library
npm install
npm run dev
```

Open http://localhost:3000. Production check:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

## 10. Deployment readiness

- Code, build and public end-to-end tests are ready for Vercel.
- Deploy is **not ready for authenticated use** until the two migrations are applied
  to the existing Supabase project and the live smoke test passes.
- Supabase Auth URL Configuration must include the Vercel domain and
  `https://<domain>/auth/callback`; local `.env.local` already points at
  `http://localhost:3000`.
- Add `SUPABASE_SECRET_KEY` in Vercel for account deletion.
- No secrets are committed; `.env.local` is ignored by git.
