import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Annotation, Bookmark, BookWithProgress, Highlight, Notebook } from "@/types";
import { getBookById } from "@/server/books/queries";
import { getSignedUrlTtlSeconds } from "@/server/config";
import { signBookUrl } from "@/server/storage/access";
import { mapAnnotationRow, mapBookmarkRow, mapHighlightRow, mapNotebookRow } from "@/server/mappers";

export interface ReaderData {
  book: BookWithProgress;
  fileUrl: string;
  expiresAt: number;
  bookmarks: Bookmark[];
  highlights: Highlight[];
  annotations: Annotation[];
  notebooks: Notebook[];
}

export async function getReaderData(
  supabase: SupabaseClient,
  userId: string,
  bookId: string,
): Promise<ReaderData | null> {
  const book = await getBookById(supabase, userId, bookId);
  if (!book) return null;

  const ttl = getSignedUrlTtlSeconds();
  const [fileUrl, bookmarksResult, highlightsResult, annotationsResult, notebooksResult] = await Promise.all([
    signBookUrl(supabase, book.storage_path, ttl),
    supabase.from("bookmarks").select("*").eq("book_id", bookId).eq("user_id", userId).order("page_number", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("highlights").select("*").eq("book_id", bookId).eq("user_id", userId).order("page_number", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("annotations").select("*").eq("book_id", bookId).eq("user_id", userId).order("page_number", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("notebooks").select("*").eq("user_id", userId).order("is_default", { ascending: false }).order("created_at", { ascending: true }),
  ]);

  if (!fileUrl) {
    throw new Error("Could not create a secure link for this PDF. Check the private PDF storage buckets and try again.");
  }
  if (bookmarksResult.error) throw new Error(bookmarksResult.error.message);
  if (highlightsResult.error) throw new Error(highlightsResult.error.message);
  if (annotationsResult.error) throw new Error(annotationsResult.error.message);
  if (notebooksResult.error) throw new Error(notebooksResult.error.message);

  return {
    book,
    fileUrl,
    expiresAt: Date.now() + ttl * 1000,
    bookmarks: (bookmarksResult.data ?? []).map((row) => mapBookmarkRow(row as Record<string, unknown>)),
    highlights: (highlightsResult.data ?? []).map((row) => mapHighlightRow(row as Record<string, unknown>)),
    annotations: (annotationsResult.data ?? []).map((row) => mapAnnotationRow(row as Record<string, unknown>)),
    notebooks: (notebooksResult.data ?? []).map((row) => mapNotebookRow(row as Record<string, unknown>)),
  };
}

export async function getBookFileLink(
  supabase: SupabaseClient,
  userId: string,
  bookId: string,
): Promise<{ url: string; expiresAt: number; ttl: number } | null> {
  const { data: book, error } = await supabase
    .from("books")
    .select("storage_path")
    .eq("id", bookId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!book?.storage_path) return null;
  if (!String(book.storage_path).startsWith(`${userId}/`)) return null;

  const ttl = getSignedUrlTtlSeconds();
  const url = await signBookUrl(supabase, String(book.storage_path), ttl);
  if (!url) {
    throw new Error("Could not sign the PDF URL.");
  }
  return { url, expiresAt: Date.now() + ttl * 1000, ttl };
}
