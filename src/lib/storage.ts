/** Private Supabase Storage buckets. Never make these public. */
export const BOOKS_BUCKET = "library-books";
export const COVERS_BUCKET = "library-covers";

/**
 * Legacy private bucket that held PDFs and covers before the split.
 * It is kept so existing uploads stay readable after the merge.
 */
export const LEGACY_BOOKS_BUCKET = "books";

export const MAX_COVER_BYTES = 5 * 1024 * 1024;

/** Expected object path for a PDF: {user_id}/{book_id}.pdf */
export function expectedPdfPath(userId: string, bookId: string): string {
  return `${userId}/${bookId}.pdf`;
}

/** Expected object path for a cover: {user_id}/{book_id}.cover.jpg */
export function expectedCoverPath(userId: string, bookId: string): string {
  return `${userId}/${bookId}.cover.jpg`;
}
