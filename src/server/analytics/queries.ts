import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BookmarkWithBook,
  Collection,
  HighlightWithBook,
  NoteWithSearchMeta,
  Profile,
  ReadingGoal,
  SearchResults,
} from "@/types";
import { SEARCH_RESULT_LIMIT } from "@/lib/constants";
import { buildActivitySummary, type ActivitySummary } from "@/lib/analytics";
import { mapBookmarkRow, mapHighlightRow, mapNoteRow } from "@/server/mappers";
import { fetchAllReadingSessions, getBooks } from "@/server/books/queries";
import { getActiveGoals } from "@/server/notebooks/queries";

export interface AnalyticsData {
  summary: ActivitySummary;
  totalBooks: number;
  completedBooks: number;
  goals: ReadingGoal[];
  profile: Profile;
}

export async function getAnalyticsData(
  supabase: SupabaseClient,
  userId: string,
  profile: Profile,
): Promise<AnalyticsData> {
  const [sessions, totalResult, completedResult, goals] = await Promise.all([
    fetchAllReadingSessions(supabase, userId),
    supabase.from("books").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("books")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "completed"),
    getActiveGoals(supabase, userId),
  ]);

  return {
    summary: buildActivitySummary(sessions, profile.timezone),
    totalBooks: totalResult.count ?? 0,
    completedBooks: completedResult.count ?? 0,
    goals,
    profile,
  };
}

function sanitizeSearch(raw: string): string {
  return raw.replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

export async function searchLibrary(
  supabase: SupabaseClient,
  userId: string,
  rawQuery: string,
): Promise<SearchResults> {
  const query = rawQuery.replace(/\s+/g, " ").trim().slice(0, 100);
  const safe = sanitizeSearch(query);
  const empty: SearchResults = {
    query,
    books: [],
    collections: [],
    notes: [],
    highlights: [],
    bookmarks: [],
  };
  if (safe.length < 2) return empty;

  const pattern = `%${safe}%`;
  const [booksResult, collectionsResult, notesResult, highlightsResult, bookmarksResult, bookMapResult] =
    await Promise.all([
      getBooks(supabase, userId, { q: safe, filter: "all", sort: "recent", page: 1, pageSize: SEARCH_RESULT_LIMIT }),
      supabase
        .from("collections")
        .select("*")
        .eq("user_id", userId)
        .or(`name.ilike.${pattern},description.ilike.${pattern}`)
        .order("name", { ascending: true })
        .limit(SEARCH_RESULT_LIMIT),
      supabase
        .from("notes")
        .select("*")
        .eq("user_id", userId)
        .or(`title.ilike.${pattern},content.ilike.${pattern}`)
        .order("updated_at", { ascending: false })
        .limit(SEARCH_RESULT_LIMIT),
      supabase
        .from("highlights")
        .select("*")
        .eq("user_id", userId)
        .or(`selected_text.ilike.${pattern},note.ilike.${pattern}`)
        .order("created_at", { ascending: false })
        .limit(SEARCH_RESULT_LIMIT),
      supabase
        .from("bookmarks")
        .select("*")
        .eq("user_id", userId)
        .ilike("title", pattern)
        .order("created_at", { ascending: false })
        .limit(SEARCH_RESULT_LIMIT),
      supabase.from("books").select("id, title, author").eq("user_id", userId),
    ]);

  const bookTitles = new Map<string, { title: string; author: string }>();
  for (const book of (bookMapResult.data ?? []) as { id: string; title: string; author: string }[]) {
    bookTitles.set(book.id, { title: book.title, author: book.author });
  }

  const notes: NoteWithSearchMeta[] = (notesResult.data ?? []).map((row) => {
    const note = mapNoteRow(row as Record<string, unknown>);
    return {
      ...note,
      book_title: note.book_id ? bookTitles.get(note.book_id)?.title ?? null : null,
    };
  });

  const highlights: HighlightWithBook[] = (highlightsResult.data ?? []).map((row) => {
    const highlight = mapHighlightRow(row as Record<string, unknown>);
    return {
      ...highlight,
      book_title: bookTitles.get(highlight.book_id)?.title ?? "Deleted book",
      book_author: bookTitles.get(highlight.book_id)?.author ?? "",
    };
  });

  const bookmarks: BookmarkWithBook[] = (bookmarksResult.data ?? []).map((row) => {
    const bookmark = mapBookmarkRow(row as Record<string, unknown>);
    return {
      ...bookmark,
      book_title: bookTitles.get(bookmark.book_id)?.title ?? "Deleted book",
      book_author: bookTitles.get(bookmark.book_id)?.author ?? "",
    };
  });

  return {
    query,
    books: booksResult.books,
    collections: ((collectionsResult.data ?? []) as Collection[]),
    notes,
    highlights,
    bookmarks,
  };
}
