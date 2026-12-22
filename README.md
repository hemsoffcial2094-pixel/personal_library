# LIBRARY

A private digital library for PDF books. Upload your books, read them in a calm PDF.js reader, keep highlights, margin notes, bookmarks and notebooks attached to the page, and follow your reading habits from real sessions.

Built with Next.js (App Router), strict TypeScript, Tailwind CSS, shadcn-style UI primitives, Supabase (PostgreSQL, Auth, private Storage, Row Level Security), PDF.js, Zod, React Hook Form, Vitest, Playwright and Sentry.

## What is included

- Email and password accounts with signup confirmation, login, password reset and onboarding.
- Private bookshelf with grid and list views, search, filters, sorting, multi-select, bulk favorite and delete.
- PDF upload with direct signed upload to a private bucket, page count detection, first-page cover rendering and a Server Action commit.
- Collections with colors, descriptions and book membership.
- Distraction-free reader: page thumbnails, PDF outline, in-book text search, zoom, keyboard shortcuts, bookmarks, highlight and underline colors, margin notes, reading position memory, progress heartbeats and three reading backgrounds (paper, sepia, ink).
- Notebook workspace: general notebook, one notebook per book, Markdown notes with preview, tags, page links, quotations and Markdown export.
- Reading history and statistics built from saved sessions: totals, streaks, daily, weekly and monthly charts, goals.
- Global search across books, collections, notes, highlights and bookmarks.
- Settings: profile, reading theme, timezone, daily goal, reading goals, password, full JSON backup and permanent account deletion.
- Public landing page, legal pages, custom 404 and error boundaries.

## Setup

### 1. Requirements

- Node.js 24 (tested with 24.13.1) and npm 11.
- A Supabase project (free tier is enough).
- Optional: a Sentry project on the free Developer plan.

### 2. Install

```bash
npm install
```

`postinstall` copies the PDF.js worker, cmaps, standard fonts and wasm files into `public/pdfjs`.

### 3. Create the database

Open the Supabase SQL Editor for your project and run the migration files in order:

```text
supabase/migrations/20261216000001_initial_schema.sql
supabase/migrations/20261217000001_security_hardening.sql
supabase/migrations/20261217000002_legacy_storage_compat.sql
```

If your Supabase project already has the initial schema and older data, run only
`20261217000001_security_hardening.sql` and `20261217000002_legacy_storage_compat.sql`.
The second one keeps existing files in the legacy `books` bucket readable and deletable
by their owner. Do not drop the legacy bucket and do not rerun the initial schema.

With the Supabase CLI you can also run:

```bash
supabase db push
```

The migrations create all 13 user-owned tables plus the `rate_limits` table, indexes, triggers, transactional functions, Row Level Security policies, persistent rate limiting, audit hardening and the private `library-books` (PDF only) and `library-covers` Storage buckets with per-user policies. Existing files in the legacy `books` bucket are kept and stay available to their owners through owner-only read and delete policies; new uploads use the two new buckets.

To verify RLS and storage policies, run `supabase/tests/rls_security_test.sql` in the SQL Editor. It creates two test accounts, checks isolation, and rolls everything back.

### 4. Configure Authentication URLs

In Supabase Dashboard → Authentication → URL Configuration:

- Site URL: `http://localhost:3000` for local development, or your production URL.
- Redirect URLs: add `http://localhost:3000/auth/callback` and `https://your-domain/auth/callback`.

Email and password sign-in must be enabled. Confirm email is recommended.

### 5. Environment variables

Copy `.env.example` to `.env.local` and fill in:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. Safe for the browser. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Publishable (anon) key. RLS protects all data. |
| `SUPABASE_SECRET_KEY` | For account deletion | Server-only service role key. Never add `NEXT_PUBLIC_`. Used only for account deletion and storage cleanup. |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public origin, no trailing slash. Used in metadata and auth links. |
| `MAX_UPLOAD_MB` | No | Upload limit. Default 45, maximum 50 (bucket limit). |
| `SIGNED_URL_TTL_SECONDS` | No | Lifetime of signed PDF links. Default 120. |
| `NEXT_PUBLIC_SENTRY_DSN` | No | Enables browser error reporting. |
| `SENTRY_DSN` | No | Enables server and edge error reporting. |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | No | Source map upload during production builds. |
| `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE` | No | Show contact details in the footer and legal pages. |

Without the public Supabase variables the site stays up and the auth pages show setup instructions instead of pretending sign-in works.

### 6. Run

```bash
npm run dev
```

Open http://localhost:3000, create an account, confirm the email, complete onboarding and upload a PDF.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Copies PDF assets and starts the dev server. |
| `npm run build` | Copies PDF assets and builds for production. |
| `npm run start` | Serves the production build. |
| `npm run lint` | ESLint with the Next.js config. |
| `npm run typecheck` | `tsc --noEmit` in strict mode. |
| `npm test` | Vitest unit tests. |
| `npm run test:e2e` | Playwright smoke tests. Uses installed Google Chrome by default. |
| `npm run pdf:assets` | Re-copies the PDF.js runtime files. |

## Security model

- Authorization is checked on the server: proxy, layouts, Server Actions, route handlers and database RLS. The user id always comes from the verified JWT, never from request input.
- Every table has RLS enabled. Child tables verify ownership of the linked book, collection, notebook or highlight, not only `user_id`.
- Authentication (sign up, login, verification resend, password reset) runs through Server Actions with Zod validation, persistent PostgreSQL rate limits, non-enumerating responses and audit logging. Cookies are HttpOnly, SameSite=Lax and Secure in production.
- The private PDF bucket `library-books` accepts PDFs only; `library-covers` holds small JPEG covers. Uploads use server-issued signed upload tokens bound to random object names in the user's folder. The commit step downloads the object and verifies the real PDF header/EOF bytes, SHA-256 checksum and duplicates. Downloads use short-lived signed URLs.
- The service role key is imported only in `src/server/supabase/admin.ts` with `server-only`, and is used only for account deletion and storage cleanup.
- Account deletion re-verifies the password, removes both storage folders, then deletes the auth user; database rows cascade and a minimal deletion audit event is kept.
- Persistence-backed rate limits (`consume_rate_limit`) cover login, registration, password reset, verification resend, uploads, search, notes, exports, password changes and account deletion.
- Audit records are append-only for users; security events never include passwords, tokens, keys or document contents.
- Security headers (CSP, HSTS in production, frame and referrer protection, COOP, nosniff) are set in `next.config.ts`. Route handlers return structured errors with request IDs and never expose SQL errors or stack traces.
- Zod validates all input on the server and strips unknown fields (no mass assignment). No secrets are stored in source code.

See `docs/API.md`, `docs/BACKUP_RECOVERY.md`, `docs/SECURITY_AUDIT.md` and `docs/QA_RELEASE_REPORT.md` for the API reference, backup/recovery steps, the security report and the QA release-readiness report.

## Testing

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Unit tests cover activity analytics and streaks, PDF highlight geometry and text search, validation schemas, formatting helpers and Markdown sanitization.

Playwright tests cover the public pages, legal pages, custom 404, the auth pages, the redirect guard for protected routes, responsive public layouts from 360 px to desktop, robots/noindex controls, security headers, metadata/Open Graph tags and the API error contract. They run without Supabase credentials.

Not covered automatically without credentials: real signup and email confirmation, login, onboarding, PDF upload, reading and annotation flows against Supabase, and account deletion. Add a `.env.local` with a test Supabase project and extend `tests/e2e` to cover them.

## Sentry

Sentry is optional and uses the free Developer plan. Set `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_DSN` to enable it in production. Error reports carry tags and messages only; the app does not attach email addresses, book text or notes. Source maps upload only when `SENTRY_AUTH_TOKEN` is set.

## Free-tier notes

- Supabase free tier: 500 MB database, 1 GB file storage, 50 MB max file size. The migration sets the bucket limit to 50 MB.
- Supabase pauses inactive free projects. Keep an eye on it, or upgrade for production use.
- Sentry free Developer plan: one user, limited monthly events. Set `tracesSampleRate` lower if you need more errors.
- Hosting on Vercel's free tier works with no changes; set the same environment variables there.

## Known limits

- Uploads are PDF only. Encrypted or damaged PDFs are rejected.
- Scanned PDFs without a text layer cannot be searched or selected; they still display.
- Account deletion requires `SUPABASE_SECRET_KEY`. Without it, Settings disables deletion and explains why.
- The reader saves reading time in chunks of at most 120 seconds per heartbeat, matching the server cap. Time left unsent when the tab is closed instantly may be lost.
