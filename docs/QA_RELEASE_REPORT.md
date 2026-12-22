# LIBRARY — QA Integration and Release-Readiness Report

Date: 2026-12-17
Scope: the `library/` application (Next.js 16 App Router, Supabase PostgreSQL/Auth/Storage).
Method: automated release gates, Playwright checks against the local app, source review of
the full user journey and failure paths, and static review of SQL/RLS, storage and docs.

## Environment and limits

- No `.env.local` or Supabase project credentials exist in this workspace.
- No Docker, Supabase CLI or local PostgreSQL is installed, so migrations, RLS tests,
  Auth, Storage and the authenticated user journey could not be run live.
- No physical mobile device or remote browser was available. Responsive checks ran in
  Chromium viewports only.
- Because of this, authenticated features are **implemented and reviewed, not verified
  end to end**. They are not marked complete below.

## Release gate results

| Gate | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npx eslint .` | Pass, 0 errors, 6 warnings (`react-hooks/incompatible-library` for React Hook Form `watch`; no suppressed errors) |
| Unit tests | `npx vitest run` | Pass, 6 files / 65 tests |
| End-to-end tests | `npx playwright test` | Pass, 11 existing + 17 new release checks (28 total) |
| Production build | `npm run build` | Pass |
| Dependency audit | `npm audit --omit=dev` | Pass, 0 vulnerabilities |
| Authorization tests | `vitest` security tests + static SQL policy tests | Pass (runtime RLS blocked) |
| RLS tests | `supabase/tests/rls_security_test.sql` | Not run: no live database |
| Integration/E2E journey | Requires live Supabase project | Blocked |
| External security scans | OWASP ZAP / Semgrep / live pen test | Not available in this environment |

## 1. Completed features

These are implemented and covered by automated public/unit checks:

- Public landing, privacy, terms, contact placeholder, custom 404 and error boundaries.
- Auth pages render safely with setup notice when Supabase is not configured.
- Protected routes redirect unauthenticated visitors to `/login` with a sanitized `next`
  destination.
- Robots privacy: `robots.txt` disallows all crawling, pages emit `noindex, nofollow`,
  and every response sends `X-Robots-Tag: noindex, nofollow, noarchive`.
- Metadata: title templates, descriptions, favicon SVG, manifest, Open Graph and Twitter
  tags with a generated Open Graph image.
- Security headers: CSP, `nosniff`, `X-Frame-Options: DENY`, Referrer-Policy, COOP,
  Permissions-Policy, X-Robots-Tag (HSTS in production only).
- API error contract for unauthenticated, bad-origin and malformed-body requests:
  structured JSON, safe message, request ID, no stack/SQL text.
- Observability wiring: optional Sentry with PII scrubbing, sanitized server error logs
  that include the request ID for failed API requests.

Implemented in code and covered by unit/static tests, but **not verified end to end**:

- Supabase email/password registration, email confirmation, login, onboarding, logout,
  password reset and password change.
- Private PDF upload with signed upload URL, server-side byte validation, SHA-256
  duplicate detection, cover validation and orphan cleanup.
- Reader: open book, page navigation, zoom, search, bookmarks, highlights, margin notes,
  progress heartbeats, position restore.
- Book-specific notebooks, general notebooks, Markdown notes, note export, full JSON export.
- Global search, dashboard, reading statistics, collections, reading history, settings.
- Book deletion (metadata plus both storage buckets), account deletion with re-auth,
  both-bucket cleanup, cascade and minimal audit event.
- Persistent PostgreSQL rate limits and append-only audit logging.
- RLS and private storage policies (static tests pass; live SQL suite not run).

## 2. Failed tests

- No executed automated gate failed.
- Blocked, not failed: live migrations, `rls_security_test.sql`, all authenticated
  journey tests, storage failure tests, account deletion, email delivery, physical mobile
  browser testing, external security scanners.

## 3. Fixed bugs

Fixed during this QA pass:

1. **Private content could be crawled**: only page-level `robots` meta existed. Added
   `robots.txt`, an `X-Robots-Tag` header for every route (including files and APIs), and
   an Open Graph image.
2. **Missing or expired book cover showed a broken image**: `BookCover` now keeps a
   designed fallback underneath the image and switches to it if the signed cover URL
   fails to load or expires.
3. **Failed API requests were not traceable by request ID in logs**: `reportServerError`
   now accepts and logs the request ID and attaches it as a Sentry tag on every API error
   path.
4. **Settings forms lacked error associations**: added `aria-describedby`, matching
   `FieldError` ids and `aria-invalid` for profile, password, goal and delete-account
   fields.
5. **Lint issues**: removed unused imports and replaced `window.location.assign` with
   router navigation for internal pages.

Fixed during the earlier security work (see `docs/SECURITY_AUDIT.md`): upload content
spoofing and duplicate uploads, browser-side auth without limits/audit, missing persistent
rate limits, cross-owner RLS gaps, incomplete audit events, incomplete storage deletion,
missing request IDs/CSRF checks on JSON routes, default cookie attributes.

## 4. Remaining known limitations

- No live Supabase verification yet: RLS, Auth, Storage, account deletion and the whole
  authenticated journey require a test project with both migrations applied.
- CSP still allows `'unsafe-inline'` scripts/styles (documented low finding L-10); a
  nonce-based CSP needs deployment testing.
- No behavioral analytics product is installed by design (privacy policy states no
  tracking). Observability is Sentry error tracking plus server logs, request IDs and
  audit tables.
- Free-tier Supabase has no automatic backups; backups are manual (`docs/BACKUP_RECOVERY.md`).
- Account deletion requires `SUPABASE_SECRET_KEY`; without it the control is disabled.
- Scanned PDFs without a text layer cannot be searched or selected.
- Reading time in the last unsent chunk (up to 120 s) can be lost if the tab closes instantly.
- Responsive and PDF toolbar behavior on real iOS/Android browsers is unverified.
- React Hook Form `watch` warnings remain because the compiler skips memoization for those
  components; behavior is unchanged and lint passes with 0 errors.

## 5. Security findings

Full details and retest evidence are in `docs/SECURITY_AUDIT.md`. Summary:
no critical or high finding remains open in reviewed code; one low open finding (CSP
`unsafe-inline`). Static checks confirm RLS on all tables, child ownership checks,
private buckets, fixed `search_path` on `SECURITY DEFINER` functions, append-only audit
privileges, Zod allowlists, escaped Markdown rendering and no secrets in the repository.
`npm audit` reports 0 vulnerabilities. Runtime proof of RLS/Auth/Storage is still required.

## 6. Performance findings

- PDF.js is loaded dynamically; the PDF.js worker is self-hosted under `public/pdfjs`.
- Only the current PDF page is rendered; thumbnails use `IntersectionObserver` lazy loading.
- Bookshelf queries are paginated (max 48), search results capped per category, reading
  sessions fetched in pages of 1000 (max 25,000 rows).
- Images use `next/image` with signed URLs; `unoptimized` is used because Supabase signed
  URLs cannot be proxied by the image optimizer, so cover bytes are sized by the upload
  code (420 px wide) rather than the optimizer.
- No bundle analyzer or live profiling was run. Initial load, large-bookshelf performance,
  PDF load time and long-session memory must be measured against real data before release.
- Potential cost: `searchLibrary` uses `ILIKE '%term%'` patterns, which cannot use
  standard B-tree indexes on large libraries. Acceptable for a personal library; consider
  `pg_trgm` if libraries grow large.
- Progress heartbeats every 30 s and tab-hide/page-hide beacons are bounded and
  rate-limited, avoiding chatty requests.

## 7. Deployment instructions

1. Create a Supabase project and apply migrations in order:
   `supabase/migrations/20261216000001_initial_schema.sql`, then
   `supabase/migrations/20261217000001_security_hardening.sql`.
2. Run `supabase/tests/rls_security_test.sql` in the SQL editor; it must finish with
   `ROLLBACK` and no error.
3. In Supabase Auth URL Configuration set Site URL and add
   `https://<domain>/auth/callback`; enable email confirmation and production SMTP.
4. Set environment variables (see `.env.example`): required
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `NEXT_PUBLIC_SITE_URL`; `SUPABASE_SECRET_KEY` for account deletion; optional Sentry
   keys, `MAX_UPLOAD_MB`, `SIGNED_URL_TTL_SECONDS` and contact details.
5. Deploy to Vercel or any Node 24 host with `npm ci && npm run build && npm run start`.
6. Verify in production: HTTPS and HSTS header, `robots.txt`, `X-Robots-Tag`, the full
   journey in Section 1 against the deployed project, and that both buckets are private.
7. Only after live checks pass should the authenticated features be marked complete.

## 8. Backup and restore instructions

See `docs/BACKUP_RECOVERY.md` for the full procedure. No automatic backups exist on the
free tier:

- Dump the database with `supabase db dump`/`pg_dump`, plus roles and data.
- Export the storage inventory with `supabase/tests/storage_inventory.sql` and archive
  bucket objects separately.
- Users can self-export JSON via **Settings → Download full backup** and Markdown per
  notebook.
- Restore into a new project: apply migrations, restore data/auth rows, recreate storage
  objects at the same paths, update environment and Auth URLs, then run the checklist
  (row counts, storage inventory, RLS test, sign-in and book open).

## Addendum — connected Supabase project

After the initial report, the user provided a connected `.env.local` (public URL and
publishable key only; kept gitignored). Public configuration checks now pass against
the live project: auth pages render real forms, protected routes redirect with `next`,
and all 28 Playwright tests pass with the environment present. The live probe shows
the project still has only the initial schema (no `rate_limits`, `file_checksum`,
renamed columns). Live authenticated testing stays blocked until
`20261217000001_security_hardening.sql` and
`20261217000002_legacy_storage_compat.sql` are applied. See `docs/MERGE_REPORT.md`.

## Release verdict

Automated gates pass and the public surface is ready. Release is **conditional**:
authenticated end-to-end verification against a live staging Supabase project, the SQL
RLS suite, and a real mobile browser pass are still required before production sign-off.
