"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  bookCommitSchema,
  bookUpdateSchema,
  bulkDeleteSchema,
  bulkFavoriteSchema,
  setFavoriteSchema,
  uuidSchema,
  type BookCommitValues,
  type BookUpdateValues,
} from "@/lib/validation/books";
import type { ActionResult } from "@/types";
import { failure, getActionContext, sessionExpired, validationFailure } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { getMaxUploadBytes } from "@/server/config";
import { BOOKS_BUCKET, COVERS_BUCKET, LEGACY_BOOKS_BUCKET, MAX_COVER_BYTES, expectedCoverPath, expectedPdfPath } from "@/lib/storage";
import { isMissingBucketError } from "@/server/storage/access";
import { validateCoverUpload, validatePdfUpload } from "@/server/books/pdf-validation";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent } from "@/server/security/audit";

const deleteBookSchema = z.object({ bookId: uuidSchema });

type ActionContextValue = NonNullable<Awaited<ReturnType<typeof getActionContext>>>;

function revalidateLibrary(bookId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/books");
  revalidatePath("/collections");
  revalidatePath("/reading");
  revalidatePath("/statistics");
  revalidatePath("/bookmarks");
  revalidatePath("/highlights");
  revalidatePath("/history");
  revalidatePath("/notes");
  if (bookId) {
    revalidatePath(`/books/${bookId}`);
    revalidatePath(`/read/${bookId}`);
  }
}

async function removeUploadedObjects(
  ctx: ActionContextValue,
  paths: { pdfPath?: string; coverPath?: string | null },
): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  if (paths.pdfPath) {
    tasks.push(
      ctx.supabase.storage.from(BOOKS_BUCKET).remove([paths.pdfPath]).then(({ error }) => {
        if (error) reportServerError("books.cleanup.pdf", error);
      }),
    );
  }
  if (paths.coverPath) {
    tasks.push(
      ctx.supabase.storage.from(COVERS_BUCKET).remove([paths.coverPath]).then(({ error }) => {
        if (error) reportServerError("books.cleanup.cover", error);
      }),
    );
  }
  await Promise.all(tasks);
}

export async function commitBookAction(values: BookCommitValues): Promise<ActionResult<{ bookId: string }>> {
  const parsed = bookCommitSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  const data = parsed.data;
  const pdfPath = expectedPdfPath(ctx.user.id, data.id);
  const coverPath = expectedCoverPath(ctx.user.id, data.id);

  if (data.storagePath !== pdfPath) {
    return { ok: false, error: "The upload path is not valid for your account." };
  }
  if (data.coverPath !== null && data.coverPath !== coverPath) {
    return { ok: false, error: "The cover path is not valid for your account." };
  }
  if (data.pageCount < 1) {
    return { ok: false, error: "The PDF has no readable pages." };
  }

  try {
    const rate = await consumeRateLimits(ctx.supabase, [
      { action: "book.upload", identifier: ctx.user.id, limit: 30, windowSeconds: 3600 },
    ]);
    if (!rate.allowed) return { ok: false, error: RATE_LIMIT_MESSAGE };

    // Download the object the browser uploaded and verify the real bytes.
    const { data: pdfBlob, error: downloadError } = await ctx.supabase.storage
      .from(BOOKS_BUCKET)
      .download(data.storagePath);
    if (downloadError || !pdfBlob) {
      reportServerError("books.commit.download", downloadError);
      await removeUploadedObjects(ctx, { pdfPath: data.storagePath, coverPath: data.coverPath });
      return { ok: false, error: "The uploaded PDF could not be verified. Upload it again." };
    }

    const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer());
    const validation = validatePdfUpload(pdfBytes, {
      maxBytes: getMaxUploadBytes(),
      expectedSize: data.fileSize,
    });
    if (!validation.ok) {
      await removeUploadedObjects(ctx, { pdfPath: data.storagePath, coverPath: data.coverPath });
      await logAuditEvent(ctx.supabase, {
        action: "book.upload_rejected",
        resourceType: "book",
        resourceId: data.id,
        metadata: { reason: validation.reason },
      });
      return { ok: false, error: validation.message };
    }

    // Duplicate detection by SHA-256 content checksum (unique per user in the DB).
    const { data: duplicate, error: duplicateError } = await ctx.supabase
      .from("books")
      .select("id")
      .eq("user_id", ctx.user.id)
      .eq("file_checksum", validation.checksum)
      .maybeSingle();
    if (duplicateError) {
      await removeUploadedObjects(ctx, { pdfPath: data.storagePath, coverPath: data.coverPath });
      return failure("books.commit.duplicateCheck", duplicateError, "Could not save this book. Try again.");
    }
    if (duplicate?.id) {
      await removeUploadedObjects(ctx, { pdfPath: data.storagePath, coverPath: data.coverPath });
      return { ok: false, error: "This PDF is already in your library." };
    }

    // Validate the optional cover as a real JPEG; drop it if it is not.
    let verifiedCoverPath: string | null = data.coverPath;
    if (verifiedCoverPath) {
      const { data: coverBlob, error: coverError } = await ctx.supabase.storage
        .from(COVERS_BUCKET)
        .download(verifiedCoverPath);
      if (coverError || !coverBlob) {
        verifiedCoverPath = null;
      } else {
        const coverBytes = new Uint8Array(await coverBlob.arrayBuffer());
        if (!validateCoverUpload(coverBytes, MAX_COVER_BYTES).ok) {
          await ctx.supabase.storage.from(COVERS_BUCKET).remove([verifiedCoverPath]);
          verifiedCoverPath = null;
        }
      }
    }

    const { error } = await ctx.supabase.rpc("create_book_with_progress", {
      p_id: data.id,
      p_title: data.title,
      p_author: data.author,
      p_description: data.description,
      p_storage_path: data.storagePath,
      p_cover_path: verifiedCoverPath,
      p_cover_color: data.coverColor,
      p_genre: data.genre,
      p_published_year: data.publishedYear,
      p_page_count: data.pageCount,
      p_file_size: validation.size,
      p_collection_id: data.collectionId,
      p_file_checksum: validation.checksum,
    });

    if (error) {
      // The database transaction rolled back; remove the orphaned upload.
      await removeUploadedObjects(ctx, { pdfPath: data.storagePath, coverPath: verifiedCoverPath });
      return failure("books.commit", error, "Could not save this book. The upload was removed. Try again.", {
        "23505": "This PDF is already in your library.",
        "P0002": "The selected collection no longer exists.",
      });
    }

    revalidateLibrary(data.id);
    return { ok: true, data: { bookId: data.id } };
  } catch (error) {
    await removeUploadedObjects(ctx, { pdfPath: data.storagePath, coverPath: data.coverPath });
    return failure("books.commit", error, "Could not save this book. Try again.");
  }
}

export async function updateBookAction(values: BookUpdateValues): Promise<ActionResult> {
  const parsed = bookUpdateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    // Allowlist of mutable columns. Ownership fields are never accepted from input.
    const { data, error } = await ctx.supabase
      .from("books")
      .update({
        title: parsed.data.title,
        author: parsed.data.author,
        description: parsed.data.description,
        genre: parsed.data.genre,
        published_year: parsed.data.publishedYear,
        cover_color: parsed.data.coverColor,
      })
      .eq("id", parsed.data.bookId)
      .eq("user_id", ctx.user.id)
      .select("id")
      .maybeSingle();

    if (error) return failure("books.update", error, "Could not update this book. Try again.");
    if (!data) {
      await logAuditEvent(ctx.supabase, {
        action: "permission.denied",
        resourceType: "book",
        resourceId: parsed.data.bookId,
      });
      return { ok: false, error: "This book could not be found in your library." };
    }

    await logAuditEvent(ctx.supabase, {
      action: "book.updated",
      resourceType: "book",
      resourceId: parsed.data.bookId,
    });

    revalidateLibrary(parsed.data.bookId);
    return { ok: true };
  } catch (error) {
    return failure("books.update", error, "Could not update this book. Try again.");
  }
}

export async function setFavoriteAction(input: { bookId: string; isFavorite: boolean }): Promise<ActionResult> {
  const parsed = setFavoriteSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("books")
      .update({ is_favorite: parsed.data.isFavorite })
      .eq("id", parsed.data.bookId)
      .eq("user_id", ctx.user.id)
      .select("id")
      .maybeSingle();
    if (error) return failure("books.favorite", error, "Could not update the favorite status. Try again.");
    if (!data) return { ok: false, error: "This book could not be found in your library." };

    revalidateLibrary(parsed.data.bookId);
    revalidatePath("/search");
    return { ok: true };
  } catch (error) {
    return failure("books.favorite", error, "Could not update the favorite status. Try again.");
  }
}

export async function bulkSetFavoriteAction(input: {
  bookIds: string[];
  isFavorite: boolean;
}): Promise<ActionResult<{ updated: number }>> {
  const parsed = bulkFavoriteSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("books")
      .update({ is_favorite: parsed.data.isFavorite })
      .in("id", parsed.data.bookIds)
      .eq("user_id", ctx.user.id)
      .select("id");
    if (error) return failure("books.bulkFavorite", error, "Could not update the selected books. Try again.");

    revalidateLibrary();
    revalidatePath("/search");
    return { ok: true, data: { updated: data?.length ?? 0 } };
  } catch (error) {
    return failure("books.bulkFavorite", error, "Could not update the selected books. Try again.");
  }
}

async function deleteOneBook(
  ctx: ActionContextValue,
  bookId: string,
): Promise<{ ok: true; removed: boolean } | { ok: false; error: string }> {
  const { data, error } = await ctx.supabase.rpc("delete_book", { p_book_id: bookId });
  if (error) {
    const mapped = failure("books.delete", error, "Could not delete this book. Try again.", {
      P0002: "This book could not be found in your library.",
    });
    return { ok: false, error: mapped.error ?? "Could not delete this book." };
  }

  const paths = (data ?? {}) as { storage_path?: string; cover_path?: string | null };
  const userId = ctx.user.id;
  const pdfPath = paths.storage_path && paths.storage_path.startsWith(`${userId}/`) ? paths.storage_path : null;
  const coverPath = paths.cover_path && paths.cover_path.startsWith(`${userId}/`) ? paths.cover_path : null;

  if (pdfPath) {
    const { error: removeError } = await ctx.supabase.storage.from(BOOKS_BUCKET).remove([pdfPath]);
    if (removeError) reportServerError("books.delete.storagePdf", removeError);
  }
  if (coverPath) {
    const { error: removeError } = await ctx.supabase.storage.from(COVERS_BUCKET).remove([coverPath]);
    if (removeError) reportServerError("books.delete.storageCover", removeError);
  }

  // Files uploaded before the bucket split live in the legacy `books` bucket.
  const legacyPaths = [pdfPath, coverPath].filter((path): path is string => Boolean(path));
  if (legacyPaths.length > 0) {
    const { error: legacyError } = await ctx.supabase.storage.from(LEGACY_BOOKS_BUCKET).remove(legacyPaths);
    if (legacyError && !isMissingBucketError(legacyError)) {
      reportServerError("books.delete.storageLegacy", legacyError);
    }
  }
  return { ok: true, removed: true };
}

export async function deleteBookAction(input: { bookId: string }): Promise<ActionResult> {
  const parsed = deleteBookSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const result = await deleteOneBook(ctx, parsed.data.bookId);
    if (!result.ok) return { ok: false, error: result.error };
    revalidateLibrary(parsed.data.bookId);
    revalidatePath("/search");
    return { ok: true };
  } catch (error) {
    return failure("books.delete", error, "Could not delete this book. Try again.");
  }
}

export async function bulkDeleteBooksAction(input: { bookIds: string[] }): Promise<ActionResult<{ deleted: number }>> {
  const parsed = bulkDeleteSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    let deleted = 0;
    let lastError: string | null = null;
    for (const bookId of parsed.data.bookIds) {
      const result = await deleteOneBook(ctx, bookId);
      if (result.ok) deleted += 1;
      else lastError = result.error;
    }

    revalidateLibrary();
    revalidatePath("/search");

    if (deleted === 0) {
      return { ok: false, error: lastError ?? "None of the selected books could be deleted." };
    }
    if (lastError) {
      return {
        ok: true,
        data: { deleted },
        error: `${deleted} books were deleted. Some could not be removed: ${lastError}`,
      };
    }
    return { ok: true, data: { deleted } };
  } catch (error) {
    return failure("books.bulkDelete", error, "Could not delete the selected books. Try again.");
  }
}
