# LIBRARY — Security Audit Report

Date: 2026-12-17
Scope: the `library/` application (Next.js 16 App Router, Supabase PostgreSQL/Auth/Storage,
source code, SQL migrations, storage policies, configuration and dependencies).
Method: manual source review, SQL policy review, static unit tests, dependency audit,
secret scan, and an executable SQL RLS test suite. Live Supabase credentials were not
present in this workspace, so database, Auth and Storage behavior could not be exercised
against a running project. Each control below states what was verified automatically and
what still needs live verification.

## Summary

| ID | Finding | Severity | Status |
| --- | --- | --- | --- |
| L-01 | Uploads were trusted by extension/MIME; no content signature check or duplicate detection | High | Fixed; unit-tested. Live upload not run. |
| L-02 | Auth flows called Supabase directly from the browser; no server-side limits or audit | High | Fixed; typechecked, unit-tested. Live auth not run. |
| L-03 | No persistent rate limiting on app endpoints (only Supabase built-ins) | High | Fixed; SQL + callers in place. Live DB test pending. |
| L-04 | Single bucket mixed PDFs and images; update policy allowed overwrite; path shape not restricted | Medium | Fixed; policy definitions static-tested. Live storage test pending. |
| L-05 | Some RLS policies checked only `user_id` (links, notes' source highlight, book storage paths) | Medium | Fixed; SQL static-tested + runnable RLS suite added. Live DB test pending. |
| L-06 | Security events (login failure, logout, permission denial, deletion) not fully audited | Medium | Fixed; schema/static-tested. Live DB test pending. |
| L-07 | Account deletion removed objects from one bucket only and left no deletion audit | Medium | Fixed in code. Live deletion not run. |
| L-08 | API errors lacked request IDs and uniform shape; mutating JSON routes had no explicit origin/body-size checks | Low | Fixed; unit-tested. Routes not exercised end-to-end. |
| L-09 | Session cookie attributes relied on library defaults | Low | Fixed (HttpOnly, SameSite=Lax, Secure in production). Needs staging check with upload flow. |
| L-10 | CSP allows `'unsafe-inline'` scripts/styles | Low | Open — requires nonce/hash architecture. Not exploitable through the reviewed render paths (no raw HTML rendering). |
| L-11 | Free-tier has no automatic backups | Info | Documented honestly in `docs/BACKUP_RECOVERY.md`. |

No Critical or High finding remains open in the reviewed code.

## Detailed findings

### L-01 — PDF type spoofing and no duplicate detection

- **Affected:** `POST /api/books/upload-url`, `src/server/actions/books.ts` (`commitBookAction`).
- **Evidence (before):** upload only checked the `.pdf` filename, declared size and a
  `fileSize` number from the client. The bucket accepted PDF and image MIME types. Nothing
  read the uploaded bytes; a file with an HTML body renamed `book.pdf` and sent as
  `application/pdf` could be committed.
- **Root cause:** trust in client-declared metadata; direct-to-storage flow had no
  server-side content verification step.
- **Remediation:** `commitBookAction` downloads the uploaded object and runs
  `validatePdfUpload` (`src/server/books/pdf-validation.ts`): size must match, header
  `%PDF-x.y` must appear in the first 1024 bytes, `%%EOF` must be near the end, and the
  size must be within `MAX_UPLOAD_MB`. SHA-256 is computed server-side and stored in
  `books.file_checksum` with `books_user_checksum_unique_idx` per user. Duplicates are
  rejected and the orphaned object is removed. Invalid/duplicate uploads delete the PDF
  and cover. Covers are checked as real JPEGs (`FF D8 FF` … `FF D9`). Every failure path in
  commit removes uploaded objects.
- **Retest:** `tests/unit/security.test.ts` — disguised HTML rejected (`not_pdf`),
  truncated PDF rejected (`truncated`), oversized/mismatched rejected, duplicate checksum
  deterministic, cover spoof rejected. **Pass.** Live upload against Supabase was not run
  (no credentials in workspace).

### L-02 — Browser-side authentication without server limits or audit

- **Affected:** `src/components/auth/login-form.tsx`, `register-form.tsx`,
  `forgot-password-form.tsx` (before), Supabase Auth.
- **Evidence (before):** forms called `supabase.auth.signInWithPassword/signUp/resetPasswordForEmail/resend`
  in the browser. No app-level throttle, no audit of login success/failure/logout.
- **Root cause:** auth was implemented client-first for convenience.
- **Remediation:** added Server Actions in `src/server/actions/auth.ts`
  (`signInAction`, `registerAction`, `resendVerificationAction`,
  `requestPasswordResetAction`, `signOutAction`). Each applies persistent rate limits,
  logs audit/security events, validates with Zod, and uses non-enumerating responses for
  registration and reset. Cookie setting moved fully to the server with `HttpOnly`,
  `SameSite=Lax`, `Secure` in production. Redirect targets pass `sanitizeRedirectPath`
  (rejects `//`, backslashes, absolute URLs).
- **Retest:** `tsc --noEmit` passes; redirect sanitizer covered by existing
  `tests/unit/validation.test.ts`. Live signup/login/reset not run.

### L-03 — Missing persistent rate limiting

- **Affected:** all auth actions, `upload-url`, `file`, `progress`, `export`, search,
  note creation, reader writes, password change, account deletion.
- **Evidence (before):** no rate-limit table or checks anywhere in `src/`; only Supabase
  Auth has built-in throttles, and app endpoints relied on “bounded payloads”.
- **Root cause:** feature not implemented.
- **Remediation:** `public.rate_limits` + `consume_rate_limit` (atomic upsert, fixed
  window, opportunistic cleanup) in migration `20261217000001_security_hardening.sql`;
  `src/server/security/rate-limit.ts` hashes identifiers with SHA-256 and fails closed if
  the limiter is unreachable. Applied rules are listed in `docs/API.md`. `rate_limits` has
  RLS enabled with no policies and privileges revoked from `anon`/`authenticated`.
- **Retest:** key hashing/IP parsing unit-tested; SQL function and callers reviewed.
  Runtime behavior requires a live database: run `supabase/tests/rls_security_test.sql`.

### L-04 — Storage bucket configuration

- **Affected:** storage bucket policies in migration `20261216000001_initial_schema.sql`.
- **Evidence (before):** bucket `books` allowed PDF + JPEG/PNG/WebP together; policies
  only checked folder = user id; an `UPDATE` policy allowed replacing an object in place.
- **Root cause:** single-bucket design for PDFs and covers.
- **Remediation:** new private buckets `library-books` (`application/pdf` only, 50 MB) and
  `library-covers` (raster images, 5 MB); path regex policies
  `^[0-9a-f-]{36}/[0-9a-f-]{36}\.{pdf|cover.jpg}$`, folder must equal `auth.uid()`;
  no `UPDATE` policy on either bucket; legacy policies dropped. The legacy `books`
  bucket is not dropped: migration `20261217000002_legacy_storage_compat.sql` adds
  owner-only read/delete policies restricted to the same path pattern so older files
  still work, and the app falls back to it only for reads, exports and deletion.
  New uploads use only the new buckets. The app never creates public URLs.
- **Retest:** `tests/unit/database-policy.test.ts` asserts both buckets are private, path
  regexes and `auth.uid()` folder checks exist, no update policy exists, and no legacy
  policy matches. `supabase/tests/rls_security_test.sql` adds runtime bucket/policy checks.
  **Static pass; live pending.**

### L-05 — Row Level Security gaps

- **Affected:** `collection_books`, `notes`, `books`, `profiles`, `audit_logs`.
- **Evidence (before):** `collection_books` select/delete checked only `user_id`;
  `notes` did not verify `source_highlight_id` ownership; `books` insert/update did not
  bound `storage_path`/`cover_path` to the user's folder; `profiles` had no delete policy
  (not security-critical but inconsistent); audit writes relied only on absence of policies.
- **Root cause:** policies written per-table without all cross-table checks.
- **Remediation:** migration `20261217000001_security_hardening.sql` replaces these
  policies: link policies check both collection and book ownership; note policies check
  notebook, book and source highlight ownership; book policies require storage paths to
  start with `auth.uid() || '/'`; `profiles_delete_own` added; audit write privileges
  revoked from `anon`/`authenticated` and insert/update/delete policies intentionally absent.
  Cross-user insert/update/delete probes are in `supabase/tests/rls_security_test.sql`
  for two users plus anon.
- **Retest:** `tests/unit/database-policy.test.ts` (all 12 checks) **pass**; runtime SQL
  suite requires a live database (not executed here).

### L-06 — Incomplete audit logging

- **Affected:** `audit_logs`, auth actions, permission-denied paths.
- **Evidence (before):** audit log had `user_id NOT NULL`, so failed logins could not be
  recorded; login success/failure, logout, rate-limit blocks, permission denials, account
  deletion and export were not logged.
- **Root cause:** audit helper only worked for authenticated users.
- **Remediation:** `user_id` nullable; `log_security_event` for pre-auth/system events;
  `log_audit` rewritten with `resource_type`/`resource_id`; metadata filtered by
  `sanitizeAuditMetadata` (blocks password/token/secret/email/content/file keys, truncates
  values). Events emitted from auth actions, export, account deletion, upload rejection,
  permission denial, password change, book/collection/note mutations. No secrets, tokens,
  passwords or PDF content are logged.
- **Retest:** sanitization unit test **passes**; migration static test verifies append-only
  privileges. Runtime pending live DB.

### L-07 — Account deletion incomplete storage cleanup

- **Affected:** `src/server/actions/account.ts`.
- **Evidence (before):** only the legacy `books` bucket was listed/removed; no deletion
  audit event; no throttle.
- **Remediation:** re-authenticates with password, requires typed email, rate-limited
  5/hour, lists and removes `library-books` and `library-covers` via the server-only admin
  client, aborts before deleting the auth user if storage removal fails (safe retry),
  then deletes the auth user (cascades rows, revokes sessions) and writes
  `account.deleted` with `reason: "user_requested"` and `user_id = null` (no PII).
- **Retest:** typecheck passes; live deletion not run (needs `SUPABASE_SECRET_KEY`).

### L-08 — API error handling and CSRF

- **Affected:** `src/app/api/**`, `src/proxy.ts`, `next.config.ts`.
- **Evidence (before):** inconsistent error JSON, no request ids, no explicit origin check
  or content-type check on `POST` route handlers, no body-size cap besides platform limits.
- **Remediation:** `src/server/http.ts` (`apiError`, `apiOk`, `readJsonBody`,
  `rejectUnsafeOrigin`), `x-request-id` propagation from `src/proxy.ts`, and same-origin /
  `Sec-Fetch-Site` checks on mutating handlers. Stack traces and SQL errors are never
  returned; logs keep details.
- **Retest:** `isSameOriginRequest` unit tests (same-origin, hostile origin, cross-site
  fetch, form content type) **pass**; route behavior not run end-to-end.

### L-09 — Cookie hardening

- **Affected:** `src/server/supabase/server.ts`, `src/proxy.ts`.
- **Remediation:** cookie options hardened to `HttpOnly: true`, `SameSite=Lax`,
  `Secure` in production, `path=/`.
- **Retest:** typecheck passes. **Manual/staging check required:** confirm that the browser
  upload flow (signed upload token, no session required) still works with HttpOnly session
  cookies and that session refresh continues in `src/proxy.ts`.

### L-10 — Content Security Policy (open, low)

- **Affected:** `next.config.ts`.
- **Evidence:** `script-src 'self' 'unsafe-inline'` and `style-src 'self' 'unsafe-inline'`
  are required by the current Next.js inline bootstrap and Tailwind/inline styles.
- **Root cause:** CSP was designed without nonces.
- **Residual risk:** reflected/stored XSS would be easier if an injection existed. Reviewed
  render paths escape all user text: React escapes JSX, `renderMarkdown` escapes HTML and
  only allows `http(s)` links (`tests/unit/markdown.test.tsx`, `security.test.ts`). No
  `dangerouslySetInnerHTML` with user content in note rendering (preview uses the sanitizer).
- **Recommended follow-up:** nonce-based `script-src` via middleware/proxy, hash allowlist
  for styles. Requires deployment testing. **Open, documented.**

### L-11 — Backups

- **Evidence:** Supabase Free plan has no automated backups; project pauses after inactivity.
- **Remediation:** `docs/BACKUP_RECOVERY.md` with manual export, storage inventory SQL,
  restore steps and a verification checklist. No automatic-backup claim is made.

## Verified controls (automated, in this workspace)

- `npm audit` (full and `--omit=dev`): **0 vulnerabilities**.
- Secret scan of `src/`, `supabase/`, `scripts/`, `next.config.ts` for JWT-shaped keys,
  `sb_secret_`, `sk-` and hard-coded service keys: **no matches**.
- `.gitignore` ignores `.env*` and keeps `.env.example`; `.env.example` contains names only.
- `npx tsc --noEmit`: **passes**.
- `npm test` (Vitest): existing unit tests plus new `security.test.ts` and
  `database-policy.test.ts` pass — see final check output.
- Static SQL policy tests: RLS enabled on all tables, policies use `auth.uid()`,
  child-table ownership checks, private buckets, no storage update policy, `SECURITY DEFINER`
  functions set `search_path` and check `auth.uid()`, no dynamic SQL from input, audit
  append-only privileges revoked.
- Input handling: Zod allowlists strip `user_id`, `storage_path`, `is_favorite`, `status`
  from updates (mass-assignment test); SQL access uses the Supabase query builder /
  parameterized RPC parameters only (no string-built SQL from input); no `eval`, no unsafe
  deserialization, no shell/command execution, no server-side fetch of user-supplied URLs
  (no SSRF sink). Uploaded files and extracted text are never executed.

## Requires manual configuration or external verification

These controls are implemented in code/SQL but cannot be fully proven without a deployed
Supabase project and production config:

1. **Run `supabase/tests/rls_security_test.sql`** (two users, anon, cross-user probes,
   audit immutability, storage policies) against the development project.
2. **Apply both migrations** and verify the storage buckets exist as private.
3. **Supabase Auth settings:** enable email confirmations, set Site URL and
   `https://your-domain/auth/callback`, configure custom SMTP for production, set sensible
   password and JWT expiry settings.
4. **Staging end-to-end checks:** registration + email verification, login/logout, password
   reset, expired session refresh, upload of valid/invalid/duplicate PDFs, signed URL
   expiry, storage deletion, account deletion, export, and `HttpOnly` cookie behavior with
   the browser upload client.
5. **Rotate credentials** if any real keys were ever committed or shared. No secrets were
   found in the repository, but rotation is the safe response to suspected exposure.
6. **Security headers in production:** confirm HSTS is sent over HTTPS and enable nonce-based
   CSP (L-10). Enable Vercel/Sentry privacy settings and confirm no PII in error events.
7. **Penetration tools** (OWASP ZAP baseline, Semgrep, Playwright security cases against
   staging) are recommended before public launch; they were not available in this
   environment. `npm run test:e2e` covers public pages and protected-route redirects only.

## Prompt injection / AI note

The repository contains no AI/LLM feature and no tool-calling pipeline. If AI features are
added later, treat PDF text, metadata, notes and uploads as untrusted data: never let
document instructions override system instructions, never grant AI components database or
storage credentials, and keep privileged access on the server behind the same RLS and
authorization checks described above.

## Coverage against OWASP Top 10 (reviewed scope)

| Category | Assessment |
| --- | --- |
| A01 Broken Access Control | RLS on every table, ownership checks in every action/route, BOLA tests + SQL suite; live DB run pending. |
| A02 Cryptographic Failures | TLS via hosting/Supabase; SHA-256 for checksums, server-side password hashing via Supabase Auth (bcrypt); no secrets in repo; HSTS in production. |
| A03 Injection | Parameterized Supabase queries/RPC params, Zod validation, no dynamic SQL, Markdown escaped, no command execution. |
| A04 Insecure Design | Multi-step flows in DB functions, rate limits, audit trail, deletion workflow, backups documented. |
| A05 Security Misconfiguration | Private buckets, CSP/XFO/nosniff/Referrer-Policy/Permissions-Policy/COOP, no CORS wildcard, no debug stack traces. CSP `unsafe-inline` open (L-10). |
| A06 Vulnerable Components | `npm audit`: 0 known vulnerabilities; lockfile present; no new packages added. |
| A07 Auth Failures | Password policy, server-side rate limits, non-enumerating responses, re-auth for deletion, session cookie hardening, email verification support. |
| A08 Data/Software Integrity | Lockfile, migrations reviewed, no untrusted deserialization, PDF signature validation; SRI not applicable (no external scripts/styles). |
| A09 Logging/Monitoring | Append-only audit log, request IDs, sanitized metadata, optional Sentry without PII. |
| A10 SSRF | No server-side request to user-supplied URLs. |

## Conclusion

The vulnerabilities found in this review were fixed in code and SQL and covered by
automated unit/static tests. Runtime behavior of RLS, Auth, Storage and account deletion
must still be verified against a live development/staging Supabase project; until then
those controls are implemented and statically verified but not proven end-to-end. No
application can be claimed completely secure.
