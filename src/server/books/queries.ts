import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Book,
  BookListQuery,
  BookListResult,
  BookWithProgress,
  Collection,
  CollectionWithCount,
  DashboardData,
  Profile,
  ReadingProgress,
  ReadingSession,
} from "@/types";
import { BOOKS_PAGE_SIZE, type BookFilter, type BookSort } from "@/lib/constants";
import { signCoverUrlMap } from "@/server/storage/access";
import { buildActivitySummary } from "@/lib/analytics";

type BookRow = Book & { collection_books?: { collection_id: string }[] };

interface InternalBookQuery extends Omit<BookListQuery, "page"> {
  page?: number;
  pageSize?: number;
  openedOnly?: boolean;
}

function sanitizeSearchTerm(value: string): string {
  return value.replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

async function signedCoverMap(
  supabase: SupabaseClient,
  paths: string[],
): Promise<Map<string, string>> {
  return signCoverUrlMap(supabase, paths, 900);
}

async function attachBookExtras(supabase: SupabaseClient, rows: BookRow[]): Promise<BookWithProgress[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const coverPaths = Array.from(
    new Set(rows.map((row) => row.cover_path).filter((path): path is string => Boolean(path))),
  );

  const { data: progressRows } = await supabase
    .from("reading_progress")
    .select("*")
    .in("book_id", ids);
  const progressMap = new Map<string, ReadingProgress>();
  for (const progress of (progressRows ?? []) as ReadingProgress[]) {
    progressMap.set(progress.book_id, progress);
  }

  const covers = await signedCoverMap(supabase, coverPaths);

  return rows.map((row) => ({
    ...(row as Book),
    progress: progressMap.get(row.id) ?? null,
    cover_url: row.cover_path ? covers.get(row.cover_path) ?? null : null,
    collection_ids: row.collection_books?.map((link) => link.collection_id) ?? [],
  }));
}

/** Paginated, filtered and sorted bookshelf query. Every statement is scoped to user_id and RLS. */
export async function getBooks(
  supabase: SupabaseClient,
  userId: string,
  query: InternalBookQuery,
): Promise<BookListResult> {
  const pageSize = Math.min(48, Math.max(1, query.pageSize ?? BOOKS_PAGE_SIZE));
  const requestedPage = Math.max(1, Math.trunc(query.page ?? 1));
  const search = sanitizeSearchTerm(query.q ?? "");

  let request = supabase
    .from("books")
    .select(query.collectionId ? "*, collection_books!inner(collection_id)" : "*", { count: "exact" })
    .eq("user_id", userId);

  if (query.collectionId) {
    request = request.eq("collection_books.collection_id", query.collectionId);
  }

  if (query.openedOnly) {
    request = request.not("last_opened_at", "is", null);
  }

  if (query.filter === "favorites") {
    request = request.eq("is_favorite", true);
  } else if (query.filter !== "all") {
    request = request.eq("status", query.filter);
  }

  if (search) {
    request = request.or(`title.ilike.%${search}%,author.ilike.%${search}%,genre.ilike.%${search}%`);
  }

  const sortKey = (query.sort ?? "recent") as BookSort;
  if (sortKey === "title") request = request.order("title", { ascending: true });
  else if (sortKey === "author") request = request.order("author", { ascending: true }).order("title", { ascending: true });
  else if (sortKey === "added") request = request.order("created_at", { ascending: false });
  else
    request = request
      .order("last_opened_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });

  const from = (requestedPage - 1) * pageSize;
  const { data, error, count } = await request.range(from, from + pageSize - 1);
  if (error) throw new Error(error.message);

  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);

  if (requestedPage > pageCount && total > 0) {
    return getBooks(supabase, userId, { ...query, page: pageCount, pageSize });
  }

  const books = await attachBookExtras(supabase, (data ?? []) as unknown as BookRow[]);
  return { books, total, page, pageCount, pageSize };
}

export async function getBookById(
  supabase: SupabaseClient,
  userId: string,
  bookId: string,
): Promise<BookWithProgress | null> {
  const { data, error } = await supabase
    .from("books")
    .select("*")
    .eq("id", bookId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const book = data as Book;
  const [{ data: progress }, { data: links }, covers] = await Promise.all([
    supabase.from("reading_progress").select("*").eq("book_id", bookId).maybeSingle(),
    supabase.from("collection_books").select("collection_id").eq("book_id", bookId),
    signedCoverMap(supabase, book.cover_path ? [book.cover_path] : []),
  ]);

  return {
    ...book,
    progress: (progress as ReadingProgress | null) ?? null,
    cover_url: book.cover_path ? covers.get(book.cover_path) ?? null : null,
    collection_ids: ((links ?? []) as { collection_id: string }[]).map((link) => link.collection_id),
  };
}

export async function getCollections(supabase: SupabaseClient, userId: string): Promise<CollectionWithCount[]> {
  const [{ data: collectionRows, error }, { data: linkRows }] = await Promise.all([
    supabase.from("collections").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("collection_books").select("collection_id").eq("user_id", userId),
  ]);
  if (error) throw new Error(error.message);

  const counts = new Map<string, number>();
  for (const link of (linkRows ?? []) as { collection_id: string }[]) {
    counts.set(link.collection_id, (counts.get(link.collection_id) ?? 0) + 1);
  }

  return ((collectionRows ?? []) as Collection[]).map((collection) => ({
    ...collection,
    book_count: counts.get(collection.id) ?? 0,
  }));
}

export async function getBookOptions(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ id: string; title: string; author: string }[]> {
  const { data, error } = await supabase
    .from("books")
    .select("id, title, author")
    .eq("user_id", userId)
    .order("title", { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; title: string; author: string }[];
}

/** Return the user's default notebook, creating it if it does not exist. */
export async function getDefaultNotebookId(supabase: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("notebooks")
    .select("id")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.id) return String(data.id);

  const { data: created, error: insertError } = await supabase
    .from("notebooks")
    .insert({
      user_id: userId,
      title: "Research Notebook",
      description: "Ideas, quotations and notes from your reading.",
      kind: "general",
      is_default: true,
    })
    .select("id")
    .single();
  if (insertError) throw new Error(insertError.message);
  return String(created.id);
}

/** Read all reading sessions in pages of 1000 so analytics never depend on a row cap. */
export async function fetchAllReadingSessions(
  supabase: SupabaseClient,
  userId: string,
  columns = "started_at, duration_seconds, pages_read",
): Promise<ReadingSession[]> {
  const pageSize = 1000;
  const maxPages = 25;
  const all: ReadingSession[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await supabase
      .from("reading_sessions")
      .select(columns)
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .range(page * pageSize, page * pageSize + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as ReadingSession[];
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return all;
}

export async function getDashboardData(
  supabase: SupabaseClient,
  userId: string,
  profile: Profile,
): Promise<DashboardData> {
  const listQuery = (filter: BookFilter, sort: BookSort, pageSize: number, openedOnly = false) =>
    getBooks(supabase, userId, { filter, sort, page: 1, pageSize, openedOnly });

  const [
    currentlyReading,
    recentlyAdded,
    recentlyOpened,
    favorites,
    totalResult,
    completedResult,
    goalResult,
    sessions,
  ] = await Promise.all([
    listQuery("reading", "recent", 4),
    listQuery("all", "added", 6),
    listQuery("all", "recent", 6, true),
    listQuery("favorites", "recent", 6),
    supabase.from("books").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("books")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "completed"),
    supabase
      .from("reading_goals")
      .select("target_value")
      .eq("user_id", userId)
      .eq("goal_type", "daily_pages")
      .eq("is_active", true)
      .maybeSingle(),
    fetchAllReadingSessions(supabase, userId),
  ]);

  const summary = buildActivitySummary(sessions, profile.timezone);

  return {
    profile,
    currentlyReading: currentlyReading.books,
    recentlyAdded: recentlyAdded.books,
    recentlyOpened: recentlyOpened.books,
    favorites: favorites.books,
    totalBooks: totalResult.count ?? 0,
    completedBooks: completedResult.count ?? 0,
    pagesRead: summary.totals.pages,
    todaySeconds: summary.totals.todaySeconds,
    streak: summary.totals.streak,
    weeklySeconds: summary.totals.weekSeconds,
    dailyPagesGoal: (goalResult.data?.target_value as number | undefined) ?? null,
    todayPages: summary.totals.todayPages,
  };
}
