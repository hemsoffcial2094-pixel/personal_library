import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BookmarkWithBook,
  HighlightWithBook,
  NotebookWithMeta,
  NoteWithMeta,
  ReadingGoal,
  SessionWithBook,
} from "@/types";
import { HISTORY_PAGE_SIZE } from "@/lib/constants";
import { mapBookmarkRow, mapHighlightRow, mapNoteRow, mapNotebookRow } from "@/server/mappers";

async function getBookTitleMaps(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ titles: Map<string, string>; authors: Map<string, string> }> {
  const { data } = await supabase.from("books").select("id, title, author").eq("user_id", userId);
  const titles = new Map<string, string>();
  const authors = new Map<string, string>();
  for (const row of (data ?? []) as { id: string; title: string; author: string }[]) {
    titles.set(row.id, row.title);
    authors.set(row.id, row.author);
  }
  return { titles, authors };
}

export async function getNotebooksWithMeta(
  supabase: SupabaseClient,
  userId: string,
): Promise<NotebookWithMeta[]> {
  const [{ data: notebooks, error }, { data: notes }, { data: books }] = await Promise.all([
    supabase.from("notebooks").select("*").eq("user_id", userId).order("is_default", { ascending: false }).order("created_at", { ascending: true }),
    supabase.from("notes").select("notebook_id").eq("user_id", userId),
    supabase.from("books").select("id, title").eq("user_id", userId),
  ]);
  if (error) throw new Error(error.message);

  const counts = new Map<string, number>();
  for (const note of (notes ?? []) as { notebook_id: string }[]) {
    counts.set(note.notebook_id, (counts.get(note.notebook_id) ?? 0) + 1);
  }
  const titles = new Map<string, string>();
  for (const book of (books ?? []) as { id: string; title: string }[]) titles.set(book.id, book.title);

  return (notebooks ?? []).map((row) => {
    const notebook = mapNotebookRow(row as Record<string, unknown>);
    return {
      ...notebook,
      book_title: notebook.book_id ? titles.get(notebook.book_id) ?? null : null,
      note_count: counts.get(notebook.id) ?? 0,
    };
  });
}

export async function getNotesWithMeta(
  supabase: SupabaseClient,
  userId: string,
): Promise<NoteWithMeta[]> {
  const [{ data: notes, error }, { data: notebooks }, { data: books }] = await Promise.all([
    supabase.from("notes").select("*").eq("user_id", userId).order("updated_at", { ascending: false }).limit(500),
    supabase.from("notebooks").select("id, title").eq("user_id", userId),
    supabase.from("books").select("id, title").eq("user_id", userId),
  ]);
  if (error) throw new Error(error.message);

  const notebookNames = new Map<string, string>();
  for (const notebook of (notebooks ?? []) as { id: string; title: string }[]) notebookNames.set(notebook.id, notebook.title);
  const bookTitles = new Map<string, string>();
  for (const book of (books ?? []) as { id: string; title: string }[]) bookTitles.set(book.id, book.title);

  return (notes ?? []).map((row) => {
    const note = mapNoteRow(row as Record<string, unknown>);
    return {
      ...note,
      notebook_name: notebookNames.get(note.notebook_id) ?? "Notebook",
      book_title: note.book_id ? bookTitles.get(note.book_id) ?? null : null,
    };
  });
}

export async function getHighlightsForUser(
  supabase: SupabaseClient,
  userId: string,
  bookId?: string,
): Promise<HighlightWithBook[]> {
  let request = supabase.from("highlights").select("*").eq("user_id", userId);
  if (bookId) request = request.eq("book_id", bookId);
  const [{ data, error }, maps] = await Promise.all([
    request.order("created_at", { ascending: false }).limit(500),
    getBookTitleMaps(supabase, userId),
  ]);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const highlight = mapHighlightRow(row as Record<string, unknown>);
    return {
      ...highlight,
      book_title: maps.titles.get(highlight.book_id) ?? "Deleted book",
      book_author: maps.authors.get(highlight.book_id) ?? "",
    };
  });
}

export async function getBookmarksForUser(
  supabase: SupabaseClient,
  userId: string,
  bookId?: string,
): Promise<BookmarkWithBook[]> {
  let request = supabase.from("bookmarks").select("*").eq("user_id", userId);
  if (bookId) request = request.eq("book_id", bookId);
  const [{ data, error }, maps] = await Promise.all([
    request.order("created_at", { ascending: false }).limit(500),
    getBookTitleMaps(supabase, userId),
  ]);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const bookmark = mapBookmarkRow(row as Record<string, unknown>);
    return {
      ...bookmark,
      book_title: maps.titles.get(bookmark.book_id) ?? "Deleted book",
      book_author: maps.authors.get(bookmark.book_id) ?? "",
    };
  });
}

export async function getSessionsPage(
  supabase: SupabaseClient,
  userId: string,
  requestedPage: number,
  pageSize = HISTORY_PAGE_SIZE,
): Promise<{ sessions: SessionWithBook[]; total: number; page: number; pageCount: number }> {
  const page = Math.max(1, Math.trunc(requestedPage));
  const { data, error, count } = await supabase
    .from("reading_sessions")
    .select("*, books(title, author, cover_color)", { count: "exact" })
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw new Error(error.message);

  type SessionRow = SessionWithBook & {
    books?: { title?: string; author?: string; cover_color?: string } | null;
  };
  const sessions = ((data ?? []) as unknown as SessionRow[]).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    book_id: row.book_id,
    started_at: row.started_at,
    ended_at: row.ended_at,
    duration_seconds: row.duration_seconds,
    start_page: row.start_page,
    end_page: row.end_page,
    pages_read: row.pages_read,
    created_at: row.created_at,
    updated_at: row.updated_at,
    book_title: row.books?.title ?? "Deleted book",
    book_author: row.books?.author ?? "",
    book_cover_color: (row.books?.cover_color as SessionWithBook["book_cover_color"]) ?? "umber",
  }));

  const total = count ?? 0;
  return { sessions, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getActiveGoals(supabase: SupabaseClient, userId: string): Promise<ReadingGoal[]> {
  const { data, error } = await supabase
    .from("reading_goals")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as ReadingGoal[];
}
