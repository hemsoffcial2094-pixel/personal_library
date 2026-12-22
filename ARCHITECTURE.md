# LIBRARY — Architecture Plan

LIBRARY is a private digital library: users upload PDF books, organize collections, read with PDF.js, annotate pages, keep a research notebook and track reading progress. This document records the design that the code implements.

## 1. System architecture

- **Framework:** Next.js 16 App Router, React 19, TypeScript strict mode.
- **Rendering:** Server Components load data through the server data layer. Client Components handle the PDF reader, forms, filters and other interactions.
- **Mutations:** Server Actions and route handlers validate input with Zod, verify the signed-in user with Supabase Auth (`auth.getClaims()`), then write through a user-scoped Supabase client so RLS applies.
- **Protected server paths:** Account deletion and full export need the Supabase service-role key. That key is read only in `src/server/supabase/admin.ts`, which imports `server-only`. No module that uses it is imported by a Client Component.
- **Multi-step writes:** PostgreSQL functions run related changes in one transaction: book insertion (book, progress, session, audit), reading heartbeat (progress, session, goal, audit), and book deletion (metadata plus audit; the object is removed from Storage by the server).
- **Error monitoring:** Sentry initializes only when a DSN is configured. Traces are sampled at 10% to stay inside the free allowance.

## 2. Folder structure

```text
library/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login, register, forgot-password, reset-password
│  │  ├─ (marketing)/privacy, terms
│  │  ├─ auth/callback, auth/confirm
│  │  ├─ onboarding/
│  │  ├─ (app)/                       protected application shell
│  │  │  ├─ dashboard, books, books/[id], read/[id]
│  │  │  ├─ collections, collections/[id]
│  │  │  ├─ reading, bookmarks, highlights, notes
│  │  │  ├─ history, statistics, settings
│  │  ├─ api/                         route handlers
│  │  ├─ error.tsx, not-found.tsx, global-error.tsx
│  ├─ components/
│  │  ├─ ui/                          shadcn/ui primitives
│  │  ├─ layout/                      sidebar, top bar, theme provider
│  │  ├─ books/                       bookshelf, grid/list, upload dialog
│  │  ├─ reader/                      PDF.js engine and panels
│  │  ├─ notes/                       notebook editor and lists
│  │  ├─ analytics/                   charts and stat cards
│  ├─ server/
│  │  ├─ supabase/                    browser, server, proxy and admin clients
│  │  ├─ auth/                        guards and audit helpers
│  │  ├─ books/                       books and collections services
│  │  ├─ reader/                      progress, bookmarks, highlights, annotations
│  │  ├─ notebooks/                   notebooks and notes services
│  │  ├─ analytics/                   statistics and history services
│  │  └─ account/                     export and deletion services
│  ├─ lib/
│  │  ├─ validation/                  Zod schemas
│  │  ├─ pdf/                         text anchoring, geometry, search helpers
│  │  ├─ utils.ts, constants.ts, export.ts
│  ├─ hooks/                          client hooks
│  ├─ types/                          database and domain types
├─ supabase/migrations/               schema, functions, RLS, storage policies
├─ tests/unit, tests/e2e
├─ public/
└─ scripts/
```

## 3. Database schema

All primary keys are UUIDs. All tables have `created_at`; mutable tables also have `updated_at` maintained by a trigger. Every user-owned row includes `user_id` referencing `auth.users(id) on delete cascade`.

| Table | Key columns | Purpose and constraints |
| --- | --- | --- |
| `profiles` | `id` (PK = auth user), `display_name`, `onboarding_completed`, `daily_goal_minutes`, `reading_theme`, `timezone` | One profile per user; created by trigger on signup. |
| `books` | `id`, `user_id`, `title`, `author`, `description`, `storage_path`, `file_size`, `page_count`, `cover_path`, `cover_color`, `genre`, `published_year`, `is_favorite`, `status` (`unread`/`reading`/`completed`), `last_opened_at` | Unique `(user_id, storage_path)`. Deletion is permanent and cascades to child rows; files are removed from Storage right after the delete RPC. Indexes on `(user_id, last_opened_at desc)` and `(user_id, created_at desc)`. |
| `collections` | `id`, `user_id`, `name`, `description`, `color` | Unique `(user_id, lower(name))`. |
| `collection_books` | `collection_id`, `book_id`, `user_id` | Composite PK `(collection_id, book_id)`; both FKs cascade; RLS checks ownership of both sides through a security-definer helper. |
| `reading_progress` | `book_id` (PK), `user_id`, `current_page`, `total_pages`, `percent_complete`, `last_read_at`, `finished_at` | `current_page > 0`; percent generated or checked 0–100. |
| `bookmarks` | `id`, `user_id`, `book_id`, `page_number`, `label`, `position`, `color` | Index `(book_id, page_number)`. `position` stores normalized page coordinates (0–1) used to restore scroll. |
| `highlights` | `id`, `user_id`, `book_id`, `page_number`, `kind` (`highlight`/`underline`), `color`, `selected_text`, `rects` (jsonb array of normalized rects), `note`, `tags` | Rects are stored as fractions of page width and height, so they remain aligned at any zoom. |
| `annotations` | `id`, `user_id`, `book_id`, `page_number`, `position` (jsonb normalized rect), `content`, `color` | Margin-style page annotations. |
| `notebooks` | `id`, `user_id`, `name`, `description`, `kind` (`general`/`book`), `book_id`, `is_default` | Default general notebook is created with the profile. |
| `notes` | `id`, `user_id`, `notebook_id`, `book_id`, `title`, `content` (Markdown), `kind` (`note`/`quotation`/`highlight`), `page_number`, `tags` (text[]), `source_highlight_id` | GIN index on `tags`; full-text search index. |
| `reading_sessions` | `id`, `user_id`, `book_id`, `started_at`, `ended_at`, `duration_seconds`, `start_page`, `end_page`, `pages_read` | Index `(user_id, started_at desc)`. |
| `reading_goals` | `id`, `user_id`, `goal_type` (`daily_minutes`/`daily_pages`/`weekly_minutes`), `target_value`, `is_active` | One active goal per type per user (partial unique index). |
| `audit_logs` | `id`, `user_id`, `action`, `entity_type`, `entity_id`, `metadata` | Append-only; users read their own logs only. |

### Transactional functions (security definer with `auth.uid()` checks)

- `create_book_with_progress(...)` — inserts a book, its progress row, an audit entry and, optionally, a collection link.
- `record_reading_heartbeat(p_book_id, p_page, p_total_pages, p_seconds, p_position)` — upserts progress, closes/extends the latest session, marks the book reading or completed, and writes an audit row. `p_seconds` is capped server-side at 120 per call.
- `delete_book(p_book_id)` — removes the book row (cascades related rows) and writes an audit log; returns the storage path so the server can remove the object.

### RLS

Every table has RLS enabled. Policies use `(select auth.uid()) = user_id` for select/insert/update/delete. `profiles` uses `id = auth.uid()`. `collection_books` checks that the user owns both the collection and the book. Storage policies on `storage.objects` allow each authenticated user to select, insert, update and delete only objects in the private `books` bucket whose first path segment equals their user id. Storage `owner_id` alone is not used in the upload check because signed uploads can be created by the server. Policies are versioned in `supabase/migrations`.

## 4. Authentication flow

1. **Register:** email + password + display name. Supabase sends a confirmation email with a PKCE code. The signup trigger creates the profile and the default notebook. If email confirmation is enabled, the user sees a "check your email" message; otherwise they continue to onboarding.
2. **Email confirmation:** the email link opens `/auth/confirm?token_hash=...&type=...&next=...`, which calls `verifyOtp` and redirects to onboarding or the requested protected page. `/auth/callback?code=...` exchanges PKCE codes for recovery and other code-based flows.
3. **Login:** email + password. Successful login goes to onboarding when `onboarding_completed` is false, otherwise to the dashboard.
4. **Logout:** server action calls `auth.signOut()` and redirects to `/login`.
5. **Forgot password:** sends a recovery email whose redirect goes through `/auth/callback?next=/reset-password`.
6. **Password update:** recovery session or signed-in user updates the password.
7. **Route protection:** `proxy.ts` refreshes the session and redirects unauthenticated users from `/onboarding` and the app group to `/login?next=...`. Signed-in users on auth pages are sent to the dashboard. Every protected page, Server Action and route handler repeats the authorization check on the server; proxy redirects are not the only control.
8. **Onboarding:** completes display name, daily goal and reading theme in a single validated mutation.
9. **Account deletion:** requires typing the account email and the current password, re-authenticates, removes Storage objects, then deletes the auth user with the service-role client. Cascades remove all data.

## 5. Storage architecture

- Buckets `library-books` (private, 50 MB, `application/pdf` only) and `library-covers` (private, 5 MB, raster images only).
- Object path: `{user_id}/{book_id}.pdf`. Covers are optional client-generated PNG/JPEG thumbnails stored at `{user_id}/{book_id}.cover.jpg`.
- **Upload:** the browser asks `POST /api/books/upload-url` with a Zod-validated payload. The server verifies the user and sends a signed upload token for a server-generated random path in the user's own folder. The browser uploads directly to Storage with `uploadToSignedUrl`, with progress. When the upload finishes, the browser calls the `commitBookAction` Server Action. It downloads the PDF, validates the real bytes (PDF header/EOF, size, JPEG cover), computes a SHA-256 checksum, rejects duplicates and runs `create_book_with_progress`. On any failure the just-uploaded objects are removed.
- **Read:** `GET /api/books/[id]/file` verifies ownership and returns a JSON payload with a signed download URL that expires after 60 seconds (configurable with `SIGNED_URL_TTL_SECONDS`, default 60). PDF.js loads this URL. The reader requests a new URL when the old one expires or the user reopens the book.
- **Delete:** the server deletes metadata and the stored PDF/cover object after an ownership check.
- **Limits enforced server-side:** PDF MIME type, `.pdf` extension, non-empty file, at most `MAX_UPLOAD_MB` (default 45). Storage enforces the bucket limit too.

## 6. Security architecture

- Authorization on every protected page, Server Action and route handler with `requireUser()` / `requireOnboardedUser()`. `getClaims()` verifies the JWT; `getUser()` is used when a fresh email is needed.
- Zod schemas in `src/lib/validation` are applied on both client (form validation) and server (mutations).
- RLS on all tables and Storage. All user-scoped queries also filter by `user_id` as defense in depth.
- Service-role key is server-only (`import "server-only"`). The browser client receives only the project URL and publishable key, which are designed to be public and remain constrained by RLS.
- Signed URLs expire quickly. PDF bytes never pass through the app server.
- Security headers in `next.config.ts`: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, Permissions-Policy. The CSP allows `blob:` and the Supabase origin for PDF.js worker and fetches.
- HTML note content is sanitized before rendering. Markdown is escaped; raw HTML is not rendered.
- Audit logging records uploads, deletes, reading milestones and account events.
- Sentry scrubs cookies and authorization headers before sending events.
- Persistent rate limiting is stored in PostgreSQL (`rate_limits` table + `consume_rate_limit` function) and shared across instances. Login, registration, password reset, verification resend, uploads, search, note creation, exports, password changes and account deletion are limited. Auth flows run through Server Actions, not the browser client. Request IDs flow through the proxy to logs and structured API errors. Details: `docs/API.md` and `docs/SECURITY_AUDIT.md`.

## 7. Implementation phases

1. Scaffold, dependencies, design tokens, shadcn primitives, docs.
2. Migrations, RLS, storage bucket policies, TypeScript database types.
3. Auth screens, callback handling, proxy protection, onboarding, settings, privacy/terms.
4. Bookshelf, upload via signed URL, book detail, collections, favorites, multi-select.
5. PDF.js reader: lazy canvas per page, text layer, zoom/fit/layout, fullscreen, thumbnails, outline, in-document search, selection highlights/underline, page and named bookmarks, annotations, notes, progress saving and restore, keyboard shortcuts, mobile controls.
6. Notebook workspace, search, reading history, analytics from database records, goals.
7. Unit tests (geometry, validation, markdown/export, formatting), component tests, Playwright tests, accessibility and responsive checks, production build.

## 8. Free-tier limitations and cost

| Service | Free allowance (checked December 2026) | Design response |
| --- | --- | --- |
| Supabase Free | 500 MB database, 1 GB file storage, 5 GB egress + 5 GB cached egress, 50,000 MAU, 2 active projects, project pauses after 7 days of low activity, no automated backups | Private bucket, direct uploads, short-lived signed URLs, pagination, lazy PDF pages, bounded upload size. Use export as a manual backup. |
| Sentry Developer | 5,000 errors/month, 5M spans/month, 50 replays, 1 user, 30-day lookback | Tracing sampled at 10%, no session replay, DSN optional. |
| Vercel Hobby | Personal, non-commercial use; function and bandwidth limits | Server work is small; PDF bytes go directly between browser and Supabase. |
| Email | Supabase's built-in SMTP is limited and intended for testing | For production, configure a custom SMTP provider. No paid service is required to run locally. |

No paid service is required for development or personal use. Costs begin only if the library exceeds the free storage, egress or database quota (for example, more than about 1 GB of PDFs) or if the project must stay online without the Supabase inactivity pause.

See `README.md` for setup steps.
