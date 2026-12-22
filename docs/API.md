# LIBRARY — API and Backend Reference

All data is private to the signed-in user. Every route, Server Action and database
function derives the user id from the verified Supabase JWT (`auth.getClaims()`), never
from request input. Row Level Security is the final enforcement layer.

## Conventions

- **Auth:** Supabase Auth cookies, set by Server Actions and refreshed in `src/proxy.ts`.
  Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- **Validation:** Zod schemas in `src/lib/validation/*` run on the server for every mutation.
  Unknown fields are stripped (no mass assignment). Mutable column lists are explicit allowlists.
- **Errors (route handlers):**

  ```json
  { "ok": false, "code": "rate_limited", "error": "Too many requests. Wait a moment and try again.", "requestId": "..." }
  ```

  Status codes: `400` invalid input, `401` no/expired session, `403` wrong origin or limit,
  `404` not found or not owned, `409` conflict, `413` payload/file too large, `429` rate limited,
  `500` internal error. Internal errors never include SQL text or stack traces.
  Diagnostics go to server logs and Sentry with the request id.
- **Request IDs:** `src/proxy.ts` generates `x-request-id` (or accepts a valid inbound one).
  Responses return it in `X-Request-Id` and error JSON. Server Actions log failures by area.
- **CSRF:** Server Actions use the Next.js built-in origin check. JSON route handlers that
  mutate state check `Origin` / `Sec-Fetch-Site` and require JSON content type.
- **Body limits:** JSON route bodies are capped at 16 KB (progress endpoint 4 KB).
- **Pagination:** list queries cap page sizes (books max 48, notes/annotations max 500 rows,
  reading sessions 20 per page). Bulk actions are capped at 100–200 ids.

## Authentication

Server Actions in `src/server/actions/auth.ts` and `src/server/actions/settings.ts`:

| Action | Input (Zod) | Rate limit (per key) | Notes |
| --- | --- | --- | --- |
| `signInAction` | `loginSchema` + optional `nextPath` | email 5 / 15 min, IP 20 / 15 min | Audits `auth.login_succeeded` / `auth.login_failed`. Redirect path sanitized. |
| `registerAction` | `registerSchema` | email 3 / hour, IP 5 / hour | Sends Supabase confirmation email. Does not reveal existing accounts. |
| `resendVerificationAction` | email | email 3 / hour, IP 5 / hour | Always reports success (no account enumeration). |
| `requestPasswordResetAction` | email | email 3 / hour, IP 10 / hour | Always reports success. Link returns through `/auth/callback?next=/reset-password`. |
| `updatePasswordAction` | `passwordUpdateSchema` | user 5 / hour | Audits `account.password_changed`. |
| `signOutAction` | — | — | Audits `auth.logout`, clears session. |
| `completeOnboardingAction` | `onboardingSchema` | — | Upserts own profile only. |

Email confirmation and PKCE callbacks are handled by `GET /auth/callback`
(`code` exchange or `token_hash` + allowed OTP `type`), redirecting only to a
sanitized same-origin path. Passwords must be 8–72 characters with a letter and a number.

Expired sessions: `getClaims()` fails, actions return “Your session has expired…”,
route handlers return `401 unauthenticated`, and `src/proxy.ts` redirects protected
pages to `/login?next=…`. `src/proxy.ts` is not the only control; every page and
mutation checks the user again on the server.

## Route handlers

| Method & path | Auth | Rate limit | Behavior |
| --- | --- | --- | --- |
| `POST /api/books/upload-url` | user | user 30 / hour | Validates filename/size with `uploadUrlRequestSchema`, checks max upload size and library cap (1000 books), creates a signed upload token for `{user_id}/{book_uuid}.pdf` in private `library-books` and optionally `{user_id}/{book_uuid}.cover.jpg` in `library-covers`. |
| `GET /api/books/[id]/file` | owner | user 240 / min | Returns a short-lived signed URL (default 120 s, `SIGNED_URL_TTL_SECONDS` 30–3600). Non-owned ids return `404` and write `permission.denied` to the audit log. |
| `POST /api/books/[id]/progress` | owner | user 120 / 5 min | Validates `progressSchema` and that the body book id matches the route. Calls `record_reading_heartbeat` (caps session seconds at 120/call). |
| `GET /api/export` | user | user 10 / 10 min | Full JSON export: profile, books, collections, links, progress, bookmarks, highlights, annotations, notebooks, notes, sessions, goals, own audit logs, plus 1-hour signed PDF/cover links. Audits `account.exported`. |
| `GET /api/export/notes?notebookId=` | owner | user 30 / hour | Markdown export of one notebook. Slugged filename. |
| `GET /auth/callback` | public | — | PKCE/OTP exchange. Rejects invalid or unknown OTP types. |

Unsupported methods are rejected by Next.js (`405`). No CORS headers are emitted, so
browsers restrict calls to the same origin.

## Server Actions (data mutations)

All actions in `src/server/actions/*` parse input with Zod, require a verified user,
filter writes by both `id` and `user_id`, and map database errors to safe messages.
Writes use explicit column allowlists, so `user_id`, ownership, storage paths and
checksum fields cannot be set from client input.

| Area | Actions | Extra limits / notes |
| --- | --- | --- |
| Books | `commitBookAction`, `updateBookAction`, `setFavoriteAction`, `bulkSetFavoriteAction`, `deleteBookAction`, `bulkDeleteBooksAction` | Commit downloads the uploaded PDF, validates real bytes (`%PDF-x.y` header, `%%EOF`, size match), computes SHA-256, rejects duplicates (`books_user_checksum_unique_idx`), validates the optional JPEG cover, inserts through `create_book_with_progress`, removes orphaned objects on any failure. Delete uses `delete_book` RPC and removes PDF/cover from their buckets. |
| Collections | `createCollectionAction`, `updateCollectionAction`, `deleteCollectionAction`, `addBooksToCollectionAction`, `removeBooksFromCollectionAction` | Adding books requires ownership; RLS also enforces both sides. |
| Reader | `createBookmarkAction`, `deleteBookmarkAction`, `createHighlightAction`, `deleteHighlightAction`, `createAnnotationAction`, `deleteAnnotationAction`, `updateReaderThemeAction` | 120 writes / hour per user per type. Rects/positions validated and clamped to page bounds. |
| Notes | `createNotebookAction`, `updateNotebookAction`, `deleteNotebookAction`, `openBookNotebookAction`, `saveNoteAction`, `deleteNoteAction`, `createQuickNoteAction`, `saveHighlightAsNoteAction` | Note creation 60 / hour per user. Notebook and source highlight must belong to the user. Default notebook cannot be deleted. |
| Settings | `updateProfileSettingsAction`, `updatePasswordAction`, `setReadingGoalAction` | Profile updates only display name, goal, theme, timezone. |
| Account | `deleteAccountAction` | Requires typed email + current password re-authentication. Rate limit 5 / hour. Lists and deletes all objects in both buckets, then deletes the auth user (FK cascades remove rows), then writes a minimal `account.deleted` event with no personal data. Aborts before deletion on storage errors. |
| Onboarding | `completeOnboardingAction` | Profile upsert for own id only. |

## PDF storage

- Buckets: `library-books` (private, 50 MB object limit, `application/pdf` only) and
  `library-covers` (private, 5 MB, JPEG/PNG/WebP). No public URLs are ever created.
- Legacy bucket: `books` is kept for PDFs and covers uploaded before the bucket split.
  Owner-only read and delete policies and app fallbacks let existing books open, export
  and delete. New uploads never write to it.
- Object names are random UUIDs generated by the server: `{user_id}/{book_id}.pdf` and
  `{user_id}/{book_id}.cover.jpg`.
- Storage RLS requires the first folder to equal `auth.uid()` and the path to match the
  exact UUID pattern. There is no UPDATE policy, so objects cannot be overwritten in place.
- Upload: browser uploads directly with a server-issued signed upload token
  (`upsert: false`) and shows progress; the commit action verifies the real bytes server-side.
- Downloads: only authorized owners get signed URLs with short TTL. Links are never permanent.
- Deletion: server verifies ownership, removes metadata, then removes the objects.

## Rate limiting

Persistent, shared across instances, stored in PostgreSQL (`public.rate_limits`) and
consumed atomically by `consume_rate_limit(key, limit, window_seconds)`. Identifiers
(emails, IPs, user ids) are hashed into keys with SHA-256. The function is executable
by `anon` and `authenticated` (needed for pre-login flows) and the table itself has
RLS with no policies. If the limiter cannot be reached, sensitive flows fail closed.

Limits: login, registration, resend verification, password reset, upload URL, book
commit, progress, search (60/min per user), note creation, reader writes, export,
notebook export, password change, account deletion (see tables above).

## Audit logging

`public.audit_logs` is append-only for users: `SELECT` own rows only; no insert/update/delete
policies; `INSERT/UPDATE/DELETE/TRUNCATE` privileges revoked from `anon` and `authenticated`.
Writes happen only through `SECURITY DEFINER` functions with a fixed `search_path`:

- `log_audit(action, resource_type, resource_id, metadata)` — uses `auth.uid()`.
- `log_security_event(...)` — pre-auth/system events with `user_id = null`.
- Transactional RPCs write `book.created`, `book.deleted`, `book.completed`.

Metadata is filtered (blocked keys for password/token/secret/email/content/file, value
truncation). Events: `auth.login_succeeded`, `auth.login_failed`, `auth.logout`,
`auth.registered`, `auth.password_reset_requested`, `auth.rate_limited`,
`account.password_changed`, `account.exported`, `account.deleted`, `book.created`,
`book.updated`, `book.deleted`, `book.completed`, `book.upload_rejected`,
`permission.denied`, `collection.*`, `note.created`, `notebook.created`,
`onboarding.completed`.

## Database

Migrations: `supabase/migrations/20261216000001_initial_schema.sql`,
`supabase/migrations/20261217000001_security_hardening.sql` and
`supabase/migrations/20261217000002_legacy_storage_compat.sql`.

Tables: `profiles`, `books`, `collections`, `collection_books`, `reading_progress`,
`bookmarks`, `highlights`, `annotations`, `notebooks`, `notes`, `reading_sessions`,
`reading_goals`, `audit_logs`, plus `rate_limits`. All have RLS enabled. PDF binaries
are never stored in PostgreSQL. Notes on column naming: the hardening migration aligns
columns with the backend contract (`bookmarks.title/note`, `highlights.position_data`,
`annotations.position_data`, `notebooks.title`, `notes.page_reference`,
`audit_logs.resource_type/resource_id`, `profiles.avatar_path/preferences`,
`books.file_checksum`); the server maps these to the UI domain types in `src/server/mappers.ts`.
`reading_goals` keeps the normalized `goal_type` / `target_value` shape so it supports
`daily_minutes`, `daily_pages` and `weekly_minutes` without schema changes.
