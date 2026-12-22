import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Static verification of the SQL migrations. These checks fail the build if a
 * future migration removes RLS, introduces a public bucket, adds a SECURITY
 * DEFINER function without a fixed search_path, or grants audit writes to users.
 * Runtime RLS behavior is covered by supabase/tests/rls_security_test.sql.
 */

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");
const sqlFiles = readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith(".sql")).sort();
const sql = sqlFiles.map((name) => readFileSync(join(MIGRATIONS_DIR, name), "utf8")).join("\n");
const normalized = sql.replace(/\r\n/g, "\n");

const USER_TABLES = [
  "profiles",
  "books",
  "collections",
  "collection_books",
  "reading_progress",
  "bookmarks",
  "highlights",
  "annotations",
  "notebooks",
  "notes",
  "reading_sessions",
  "reading_goals",
  "audit_logs",
];

function tableBlock(table: string): string {
  const start = normalized.indexOf(`create table public.${table} (`);
  expect(start, `missing table ${table}`).toBeGreaterThanOrEqual(0);
  const end = normalized.indexOf(");", start);
  return normalized.slice(start, end);
}

function policyBodies(table: string): string[] {
  const regex = new RegExp(`create policy "[^"]+" on public\\.${table} for (select|insert|update|delete)[\\s\\S]*?;`, "g");
  return normalized.match(regex) ?? [];
}

describe("database schema migrations", () => {
  it("contains every required table", () => {
    for (const table of USER_TABLES) {
      expect(normalized).toContain(`create table public.${table} (`);
    }
    expect(normalized).toContain("create table if not exists public.rate_limits");
  });

  it("has the required columns from the backend contract", () => {
    for (const col of ["display_name", "avatar_path", "preferences", "created_at", "updated_at"]) {
      expect(normalized.toLowerCase()).toContain(col);
    }
    for (const col of ["storage_path", "cover_path", "file_size", "page_count", "status"]) {
      expect(tableBlock("books")).toContain(col);
    }
    expect(normalized).toContain("add column if not exists file_checksum text");
    expect(normalized).toMatch(/add column if not exists file_checksum text/);
    expect(normalized).toMatch(/rename column label to title/);
    expect(normalized).toMatch(/rename column rects to position_data/);
    expect(normalized).toMatch(/rename column position to position_data/);
    expect(normalized).toMatch(/rename column name to title/);
    expect(normalized).toMatch(/rename column page_number to page_reference/);
    expect(normalized).toMatch(/rename column entity_type to resource_type/);
    expect(normalized).toMatch(/rename column entity_id to resource_id/);
  });

  it("does not store PDF binary content in PostgreSQL", () => {
    for (const table of USER_TABLES) {
      const block = tableBlock(table);
      expect(block).not.toMatch(/\bbytea\b/i);
      expect(block).not.toMatch(/\bpdf_data\b/i);
    }
  });

  it("enables Row Level Security on every user-owned table and rate limits", () => {
    for (const table of [...USER_TABLES, "rate_limits"]) {
      expect(normalized.toLowerCase()).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("defines select, insert, update and delete policies for every user table except audit_logs", () => {
    for (const table of USER_TABLES.filter((name) => name !== "audit_logs")) {
      const policies = policyBodies(table);
      const kinds = new Set(policies.map((policy) => /for (\w+)/.exec(policy)?.[1]));
      if (table === "profiles") {
        expect(kinds.has("select")).toBe(true);
        expect(kinds.has("insert")).toBe(true);
        expect(kinds.has("update")).toBe(true);
      } else if (table === "collection_books") {
        expect(kinds.has("select")).toBe(true);
        expect(kinds.has("insert")).toBe(true);
        expect(kinds.has("delete")).toBe(true);
      } else {
        expect(kinds.has("select"), `${table} select`).toBe(true);
        expect(kinds.has("insert"), `${table} insert`).toBe(true);
        expect(kinds.has("update"), `${table} update`).toBe(true);
        expect(kinds.has("delete"), `${table} delete`).toBe(true);
      }
      for (const policy of policies) {
        expect(policy, `${table} policy must scope to auth.uid()`).toMatch(/auth\.uid\(\)/);
      }
    }
  });

  it("protects audit_logs from user writes and updates", () => {
    const auditPolicies = policyBodies("audit_logs");
    expect(auditPolicies).toHaveLength(1);
    expect(auditPolicies[0]).toContain("for select");
    expect(normalized).toMatch(/revoke insert, update, delete, truncate on table public\.audit_logs from anon, authenticated/);
  });

  it("checks related record ownership in child table policies", () => {
    const collectionBooks = policyBodies("collection_books").join("\n");
    expect(collectionBooks).toContain("public.collections c where c.id = collection_id and c.user_id");
    expect(collectionBooks).toContain("public.books b where b.id = book_id and b.user_id");

    for (const table of ["bookmarks", "highlights", "annotations", "reading_progress", "reading_sessions"]) {
      expect(policyBodies(table).join("\n"), `${table} must check book ownership`).toContain(
        "exists (select 1 from public.books b where b.id = book_id and b.user_id",
      );
    }

    const notes = policyBodies("notes").join("\n");
    expect(notes).toContain("public.notebooks n where n.id = notebook_id and n.user_id");
    expect(notes).toContain("public.books b where b.id = book_id and b.user_id");
    expect(notes).toContain("public.highlights h where h.id = source_highlight_id and h.user_id");

    const books = policyBodies("books").join("\n");
    expect(books).toContain("left(storage_path,");
    expect(books).toContain("left(cover_path,");
  });

  it("creates private storage buckets with per-user folder isolation and no overwrite policy", () => {
    expect(normalized).toMatch(/values \('library-books', 'library-books', false, 52428800, array\['application\/pdf'\]\)/);
    expect(normalized).toMatch(/values \('library-covers', 'library-covers', false, 5242880, array\['image\/jpeg', 'image\/png', 'image\/webp'\]\)/);
    expect(normalized).toContain("storage.foldername(name))[1] = (select auth.uid())::text");
    expect(normalized).toContain("bucket_id = 'library-books'");
    expect(normalized).toContain("name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\\.pdf$'");
    expect(normalized).toContain("name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\\.cover\\.jpg$'");
    expect(normalized).not.toMatch(/for update on storage\.objects/);
    expect(normalized).not.toMatch(/'library-(books|covers)', 'library-(books|covers)', true/);
    // Legacy bucket stays usable for existing files: owner-only read/delete, no overwrite.
    expect(normalized).toContain('"books_legacy_select_own"');
    expect(normalized).toContain('"books_legacy_delete_own"');
    expect(normalized).toContain('bucket_id = \'books\'');
    expect(normalized).not.toContain('"books_legacy_insert_own"');
  });

  it("hardens privileged functions with security definer, fixed search_path and auth.uid checks", () => {
    const functionNames = [
      "handle_new_user",
      "create_book_with_progress",
      "record_reading_heartbeat",
      "delete_book",
      "log_audit",
      "log_security_event",
      "consume_rate_limit",
      "set_updated_at",
    ];
    for (const name of functionNames) {
      const regex = new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`, "g");
      const matches = normalized.match(regex) ?? [];
      expect(matches.length, `missing function ${name}`).toBeGreaterThan(0);
      const body = matches[matches.length - 1];
      if (name !== "set_updated_at") {
        expect(body, `${name} must be security definer`).toMatch(/security definer/);
      }
      expect(body, `${name} must set search_path`).toContain("set search_path = public");
    }

    for (const name of ["create_book_with_progress", "record_reading_heartbeat", "delete_book", "log_audit"]) {
      const regex = new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`, "g");
      const matches = normalized.match(regex) ?? [];
      expect(matches[matches.length - 1], `${name} must check auth.uid()`).toContain("auth.uid()");
    }

    expect(normalized).toContain("revoke all on function public.create_book_with_progress");
    expect(normalized).toContain("revoke all on function public.record_reading_heartbeat");
    expect(normalized).toContain("revoke all on function public.delete_book");
    expect(normalized).toContain("revoke all on function public.log_audit");
  });

  it("enforces constraints and cascades on user-owned tables", () => {
    expect(normalized).toContain("references auth.users (id) on delete cascade");
    expect(normalized).toContain("check (char_length(title) between 1 and 300)");
    expect(normalized).toContain("check (status in ('unread', 'reading', 'completed'))");
    expect(normalized).toContain("check (percent_complete between 0 and 100)");
    expect(normalized).toContain("books_user_checksum_unique_idx");
    expect(normalized).toContain("unique (user_id, storage_path)");
    // Free-tier friendly; no public buckets and no automatic backup claims in SQL.
  });

  it("does not build dynamic SQL from user input inside privileged functions", () => {
    // The only dynamic SQL is the fixed trigger loop with hard-coded table names.
    expect(normalized).not.toMatch(/execute\s+(format\s*\()?\s*p_/i);
    expect(normalized).not.toMatch(/execute\s+.*\|\|\s*(p_|auth\.uid)/i);
  });

  it("never embeds real service-role keys or secrets in migrations", () => {
    expect(normalized).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/);
    expect(normalized).not.toMatch(/sb_secret_[A-Za-z0-9]/);
  });
});
