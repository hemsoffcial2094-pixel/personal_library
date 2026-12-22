import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BOOKS_BUCKET, COVERS_BUCKET, LEGACY_BOOKS_BUCKET } from "@/lib/storage";

/** True when a Storage error only means the bucket does not exist in this project. */
export function isMissingBucketError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { message?: unknown; statusCode?: unknown; code?: unknown };
  if (value.statusCode === 404) return true;
  const text = [value.message, value.code]
    .filter((item): item is string => typeof item === "string")
    .join(" ")
    .toLowerCase();
  return text.includes("bucket not found") || text.includes("nosuchbucket");
}

async function signUrlMap(
  supabase: SupabaseClient,
  buckets: string[],
  paths: string[],
  ttlSeconds: number,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (paths.length === 0) return map;

  for (const bucket of buckets) {
    const missing = paths.filter((path) => !map.has(path));
    if (missing.length === 0) break;
    try {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(missing, ttlSeconds);
      if (error) continue;
      for (const item of data ?? []) {
        if (item.path && item.signedUrl && !item.error) map.set(item.path, item.signedUrl);
      }
    } catch {
      // Try the next bucket (for example the legacy bucket for older files).
    }
  }
  return map;
}

/** Sign one PDF URL. Falls back to the legacy bucket for books uploaded before the merge. */
export async function signBookUrl(
  supabase: SupabaseClient,
  path: string,
  ttlSeconds: number,
): Promise<string | null> {
  const map = await signUrlMap(supabase, [BOOKS_BUCKET, LEGACY_BOOKS_BUCKET], [path], ttlSeconds);
  return map.get(path) ?? null;
}

/** Sign many PDF URLs with legacy bucket fallback. */
export async function signBookUrlMap(
  supabase: SupabaseClient,
  paths: string[],
  ttlSeconds: number,
): Promise<Map<string, string>> {
  return signUrlMap(supabase, [BOOKS_BUCKET, LEGACY_BOOKS_BUCKET], paths, ttlSeconds);
}

/** Sign many cover URLs with legacy bucket fallback. */
export async function signCoverUrlMap(
  supabase: SupabaseClient,
  paths: string[],
  ttlSeconds: number,
): Promise<Map<string, string>> {
  return signUrlMap(supabase, [COVERS_BUCKET, LEGACY_BOOKS_BUCKET], paths, ttlSeconds);
}
