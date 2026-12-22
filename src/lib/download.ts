export type BookFileLinkResult =
  | { ok: true; url: string; expiresAt: number }
  | { ok: false; error?: string };

export type SearchApiError = { ok: false; error?: string; code?: string; requestId?: string };

/** Ask the server for a new short-lived signed URL for a book PDF. */
export async function apiDownloadBook(bookId: string): Promise<BookFileLinkResult> {
  const response = await fetch(`/api/books/${encodeURIComponent(bookId)}/file`, {
    method: "GET",
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as
    | { ok: true; data: { url: string; expiresAt: number } }
    | { ok: false; error?: string }
    | null;
  if (!response.ok || !payload?.ok) {
    return { ok: false, error: payload && "error" in payload ? payload.error : undefined };
  }
  return { ok: true, url: payload.data.url, expiresAt: payload.data.expiresAt };
}
