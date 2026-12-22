import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Book, Note, Notebook, Profile } from "@/types";
import { signBookUrlMap, signCoverUrlMap } from "@/server/storage/access";

async function fetchAllRows<T>(
  supabase: SupabaseClient,
  table: string,
  userId: string,
  maxPages = 50,
): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("user_id", userId)
      .range(page * pageSize, page * pageSize + pageSize - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

export interface UserExport {
  app: "LIBRARY";
  version: 1;
  exported_at: string;
  profile: Profile;
  books: (Book & { pdf_download_url: string | null; cover_download_url: string | null })[];
  collections: unknown[];
  collection_books: unknown[];
  reading_progress: unknown[];
  bookmarks: unknown[];
  highlights: unknown[];
  annotations: unknown[];
  notebooks: unknown[];
  notes: unknown[];
  reading_sessions: unknown[];
  reading_goals: unknown[];
  audit_logs: unknown[];
}

export async function buildUserExport(
  supabase: SupabaseClient,
  userId: string,
  profile: Profile,
): Promise<UserExport> {
  const [
    books,
    collections,
    collectionBooks,
    readingProgress,
    bookmarks,
    highlights,
    annotations,
    notebooks,
    notes,
    readingSessions,
    readingGoals,
    auditLogs,
  ] = await Promise.all([
    fetchAllRows<Book>(supabase, "books", userId),
    fetchAllRows(supabase, "collections", userId),
    fetchAllRows(supabase, "collection_books", userId),
    fetchAllRows(supabase, "reading_progress", userId),
    fetchAllRows(supabase, "bookmarks", userId),
    fetchAllRows(supabase, "highlights", userId),
    fetchAllRows(supabase, "annotations", userId),
    fetchAllRows(supabase, "notebooks", userId),
    fetchAllRows(supabase, "notes", userId),
    fetchAllRows(supabase, "reading_sessions", userId),
    fetchAllRows(supabase, "reading_goals", userId),
    fetchAllRows(supabase, "audit_logs", userId),
  ]);

  const pdfPaths = books.map((book) => book.storage_path);
  const coverPaths = books.map((book) => book.cover_path).filter((path): path is string => Boolean(path));

  const [pdfMap, coverMap] = await Promise.all([
    signBookUrlMap(supabase, pdfPaths, 3600),
    signCoverUrlMap(supabase, coverPaths, 3600),
  ]);

  // Collection links are owned by user_id; export only links to exported books and collections.
  return {
    app: "LIBRARY",
    version: 1,
    exported_at: new Date().toISOString(),
    profile,
    books: books.map((book) => ({
      ...book,
      pdf_download_url: pdfMap.get(book.storage_path) ?? null,
      cover_download_url: book.cover_path ? coverMap.get(book.cover_path) ?? null : null,
    })),
    collections,
    collection_books: collectionBooks,
    reading_progress: readingProgress,
    bookmarks,
    highlights,
    annotations,
    notebooks,
    notes,
    reading_sessions: readingSessions,
    reading_goals: readingGoals,
    audit_logs: auditLogs,
  };
}

function escapeMarkdownText(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

export function buildNotebookMarkdown(
  notebook: Notebook,
  notes: Pick<Note, "title" | "content" | "kind" | "page_number" | "tags" | "created_at" | "updated_at">[],
  exportedAt = new Date(),
): string {
  const lines: string[] = [];
  lines.push(`# ${escapeMarkdownText(notebook.name)}`);
  lines.push("");
  if (notebook.description) {
    lines.push(escapeMarkdownText(notebook.description));
    lines.push("");
  }
  lines.push(`_Exported from LIBRARY on ${exportedAt.toISOString().slice(0, 10)} · ${notes.length} ${notes.length === 1 ? "note" : "notes"}_`);
  lines.push("");

  for (const note of notes) {
    lines.push("---");
    lines.push("");
    lines.push(`## ${escapeMarkdownText(note.title)}`);
    lines.push("");
    const meta = [
      `Kind: ${note.kind}`,
      note.page_number ? `Page: ${note.page_number}` : null,
      note.tags.length > 0 ? `Tags: ${note.tags.map((tag) => `#${tag}`).join(" ")}` : null,
      `Created: ${note.created_at.slice(0, 10)}`,
      `Updated: ${note.updated_at.slice(0, 10)}`,
    ].filter(Boolean);
    lines.push(`_${meta.join(" · ")}_`);
    lines.push("");
    lines.push(escapeMarkdownText(note.content) || "_Empty note_");
    lines.push("");
  }
  return lines.join("\n");
}
