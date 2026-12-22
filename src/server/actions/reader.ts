"use server";

import { revalidatePath } from "next/cache";
import {
  annotationCreateSchema,
  bookmarkCreateSchema,
  highlightCreateSchema,
  recordIdSchema,
  type AnnotationCreateValues,
  type BookmarkCreateValues,
  type HighlightCreateValues,
} from "@/lib/validation/reader";
import { readingThemeSchema } from "@/lib/validation/settings";
import type {
  ActionResult,
  Annotation,
  Bookmark,
  Highlight,
  ReadingTheme,
} from "@/types";
import { failure, getActionContext, sessionExpired, validationFailure } from "@/server/actions/helpers";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent } from "@/server/security/audit";
import { mapAnnotationRow, mapBookmarkRow, mapHighlightRow } from "@/server/mappers";

function revalidateReader(bookId: string) {
  revalidatePath(`/read/${bookId}`);
  revalidatePath(`/books/${bookId}`);
  revalidatePath("/bookmarks");
  revalidatePath("/highlights");
  revalidatePath("/dashboard");
}

async function allowReaderWrite(
  ctx: NonNullable<Awaited<ReturnType<typeof getActionContext>>>,
  action: string,
): Promise<boolean> {
  const outcome = await consumeRateLimits(ctx.supabase, [
    { action, identifier: ctx.user.id, limit: 120, windowSeconds: 3600 },
  ]);
  return outcome.allowed;
}

export async function createBookmarkAction(values: BookmarkCreateValues): Promise<ActionResult<Bookmark>> {
  const parsed = bookmarkCreateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();
  if (!(await allowReaderWrite(ctx, "bookmark.create"))) {
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { data, error } = await ctx.supabase
      .from("bookmarks")
      .insert({
        user_id: ctx.user.id,
        book_id: parsed.data.bookId,
        page_number: parsed.data.pageNumber,
        title: parsed.data.label,
        note: parsed.data.note ?? "",
        position: parsed.data.position,
        color: parsed.data.color,
      })
      .select("*")
      .single();
    if (error) {
      return failure("reader.bookmark.create", error, "Could not save this bookmark. Try again.", {
        "23503": "This book could not be found in your library.",
      });
    }
    revalidateReader(parsed.data.bookId);
    return { ok: true, data: mapBookmarkRow(data as Record<string, unknown>) };
  } catch (error) {
    return failure("reader.bookmark.create", error, "Could not save this bookmark. Try again.");
  }
}

export async function deleteBookmarkAction(input: { id: string }): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("bookmarks")
      .delete()
      .eq("id", parsed.data.id)
      .eq("user_id", ctx.user.id)
      .select("book_id")
      .maybeSingle();
    if (error) return failure("reader.bookmark.delete", error, "Could not remove this bookmark. Try again.");
    if (!data) return { ok: false, error: "This bookmark was already removed." };

    revalidateReader(String(data.book_id));
    return { ok: true };
  } catch (error) {
    return failure("reader.bookmark.delete", error, "Could not remove this bookmark. Try again.");
  }
}

export async function createHighlightAction(values: HighlightCreateValues): Promise<ActionResult<Highlight>> {
  const parsed = highlightCreateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();
  if (!(await allowReaderWrite(ctx, "highlight.create"))) {
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { data, error } = await ctx.supabase
      .from("highlights")
      .insert({
        user_id: ctx.user.id,
        book_id: parsed.data.bookId,
        page_number: parsed.data.pageNumber,
        kind: parsed.data.kind,
        color: parsed.data.color,
        selected_text: parsed.data.selectedText,
        position_data: parsed.data.rects,
        note: parsed.data.note,
        tags: parsed.data.tags,
      })
      .select("*")
      .single();
    if (error) {
      return failure("reader.highlight.create", error, "Could not save this highlight. Try again.", {
        "23503": "This book could not be found in your library.",
      });
    }
    revalidateReader(parsed.data.bookId);
    return { ok: true, data: mapHighlightRow(data as Record<string, unknown>) };
  } catch (error) {
    return failure("reader.highlight.create", error, "Could not save this highlight. Try again.");
  }
}

export async function deleteHighlightAction(input: { id: string }): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("highlights")
      .delete()
      .eq("id", parsed.data.id)
      .eq("user_id", ctx.user.id)
      .select("book_id")
      .maybeSingle();
    if (error) return failure("reader.highlight.delete", error, "Could not remove this highlight. Try again.");
    if (!data) return { ok: false, error: "This highlight was already removed." };

    revalidateReader(String(data.book_id));
    revalidatePath("/notes");
    return { ok: true };
  } catch (error) {
    return failure("reader.highlight.delete", error, "Could not remove this highlight. Try again.");
  }
}

export async function createAnnotationAction(values: AnnotationCreateValues): Promise<ActionResult<Annotation>> {
  const parsed = annotationCreateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();
  if (!(await allowReaderWrite(ctx, "annotation.create"))) {
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { data, error } = await ctx.supabase
      .from("annotations")
      .insert({
        user_id: ctx.user.id,
        book_id: parsed.data.bookId,
        page_number: parsed.data.pageNumber,
        content: parsed.data.content,
        color: parsed.data.color,
        position_data: parsed.data.position,
      })
      .select("*")
      .single();
    if (error) {
      return failure("reader.annotation.create", error, "Could not save this note. Try again.", {
        "23503": "This book could not be found in your library.",
      });
    }
    revalidateReader(parsed.data.bookId);
    return { ok: true, data: mapAnnotationRow(data as Record<string, unknown>) };
  } catch (error) {
    return failure("reader.annotation.create", error, "Could not save this note. Try again.");
  }
}

export async function deleteAnnotationAction(input: { id: string }): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("annotations")
      .delete()
      .eq("id", parsed.data.id)
      .eq("user_id", ctx.user.id)
      .select("book_id")
      .maybeSingle();
    if (error) return failure("reader.annotation.delete", error, "Could not remove this note. Try again.");
    if (!data) return { ok: false, error: "This note was already removed." };

    revalidateReader(String(data.book_id));
    return { ok: true };
  } catch (error) {
    return failure("reader.annotation.delete", error, "Could not remove this note. Try again.");
  }
}

export async function updateReaderThemeAction(theme: ReadingTheme): Promise<ActionResult> {
  const parsed = readingThemeSchema.safeParse(theme);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { error } = await ctx.supabase
      .from("profiles")
      .update({ reading_theme: parsed.data })
      .eq("id", ctx.user.id);
    if (error) return failure("reader.theme", error, "Could not save your reading background. Try again.");
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return failure("reader.theme", error, "Could not save your reading background. Try again.");
  }
}

export async function reportPermissionDeniedAction(resourceType: string, resourceId: string): Promise<void> {
  const ctx = await getActionContext();
  if (!ctx) return;
  await logAuditEvent(ctx.supabase, { action: "permission.denied", resourceType, resourceId });
}
