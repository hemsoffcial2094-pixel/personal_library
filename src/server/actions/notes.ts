"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { uuidSchema } from "@/lib/validation/books";
import {
  noteFormSchema,
  notebookFormSchema,
  notebookIdSchema,
  notebookUpdateSchema,
  quickNoteSchema,
  saveHighlightAsNoteSchema,
  type NoteFormValues,
  type NotebookFormValues,
  type NotebookUpdateValues,
  type QuickNoteValues,
} from "@/lib/validation/notes";
import { parseTags, truncate } from "@/lib/utils";
import type { ActionResult, Highlight } from "@/types";
import { failure, getActionContext, sessionExpired, validationFailure } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";

async function allowNoteWrite(
  ctx: NonNullable<Awaited<ReturnType<typeof getActionContext>>>,
  action = "note.create",
): Promise<boolean> {
  const outcome = await consumeRateLimits(ctx.supabase, [
    { action, identifier: ctx.user.id, limit: 60, windowSeconds: 3600 },
  ]);
  return outcome.allowed;
}

const bookIdInputSchema = z.object({ bookId: uuidSchema });

function revalidateNotes(bookId?: string | null) {
  revalidatePath("/notes");
  revalidatePath("/dashboard");
  revalidatePath("/highlights");
  revalidatePath("/search");
  if (bookId) revalidatePath(`/books/${bookId}`);
}

async function verifyNotebook(
  ctx: NonNullable<Awaited<ReturnType<typeof getActionContext>>>,
  notebookId: string,
): Promise<boolean> {
  const { data, error } = await ctx.supabase
    .from("notebooks")
    .select("id")
    .eq("id", notebookId)
    .eq("user_id", ctx.user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

async function logNoteAudit(
  ctx: NonNullable<Awaited<ReturnType<typeof getActionContext>>>,
  action: string,
  noteId: string,
): Promise<void> {
  const { error } = await ctx.supabase.rpc("log_audit", {
    p_action: action,
    p_resource_type: "note",
    p_resource_id: noteId,
    p_metadata: {},
  });
  if (error) reportServerError("notes.audit", error);
}

export async function createNotebookAction(
  values: NotebookFormValues,
): Promise<ActionResult<{ notebookId: string }>> {
  const parsed = notebookFormSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const bookId = parsed.data.kind === "book" ? parsed.data.bookId : null;
    if (bookId) {
      const { data: book, error: bookError } = await ctx.supabase
        .from("books")
        .select("id")
        .eq("id", bookId)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (bookError) return failure("notebooks.create.book", bookError, "Could not create this notebook. Try again.");
      if (!book) return { ok: false, error: "Choose a book from your library." };
    }

    const { data, error } = await ctx.supabase
      .from("notebooks")
      .insert({
        user_id: ctx.user.id,
        title: parsed.data.name,
        description: parsed.data.description,
        kind: parsed.data.kind,
        book_id: bookId,
        is_default: false,
      })
      .select("id")
      .single();

    if (error) {
      return failure("notebooks.create", error, "Could not create this notebook. Try again.", {
        "23505": "This book already has a notebook.",
      });
    }
    const notebookId = String(data.id);
    await ctx.supabase.rpc("log_audit", {
      p_action: "notebook.created",
      p_resource_type: "notebook",
      p_resource_id: notebookId,
      p_metadata: {},
    });
    revalidateNotes(bookId);
    return { ok: true, data: { notebookId } };
  } catch (error) {
    return failure("notebooks.create", error, "Could not create this notebook. Try again.");
  }
}

export async function updateNotebookAction(values: NotebookUpdateValues): Promise<ActionResult> {
  const parsed = notebookUpdateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("notebooks")
      .update({ title: parsed.data.name, description: parsed.data.description })
      .eq("id", parsed.data.notebookId)
      .eq("user_id", ctx.user.id)
      .select("id")
      .maybeSingle();
    if (error) return failure("notebooks.update", error, "Could not update this notebook. Try again.");
    if (!data) return { ok: false, error: "This notebook could not be found." };

    revalidateNotes();
    return { ok: true };
  } catch (error) {
    return failure("notebooks.update", error, "Could not update this notebook. Try again.");
  }
}

export async function deleteNotebookAction(input: { id: string }): Promise<ActionResult> {
  const parsed = notebookIdSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data: notebook, error: lookupError } = await ctx.supabase
      .from("notebooks")
      .select("is_default, book_id")
      .eq("id", parsed.data.id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (lookupError) return failure("notebooks.delete.lookup", lookupError, "Could not delete this notebook. Try again.");
    if (!notebook) return { ok: false, error: "This notebook could not be found." };
    if (notebook.is_default) {
      return { ok: false, error: "Your default notebook cannot be deleted. You can rename it instead." };
    }

    const { error } = await ctx.supabase
      .from("notebooks")
      .delete()
      .eq("id", parsed.data.id)
      .eq("user_id", ctx.user.id);
    if (error) return failure("notebooks.delete", error, "Could not delete this notebook. Try again.");

    revalidateNotes(notebook.book_id ? String(notebook.book_id) : null);
    return { ok: true };
  } catch (error) {
    return failure("notebooks.delete", error, "Could not delete this notebook. Try again.");
  }
}

export async function openBookNotebookAction(input: { bookId: string }): Promise<ActionResult<{ notebookId: string }>> {
  const parsed = bookIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data: book, error: bookError } = await ctx.supabase
      .from("books")
      .select("id, title, author")
      .eq("id", parsed.data.bookId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (bookError) return failure("notebooks.book.lookup", bookError, "Could not open the book notebook. Try again.");
    if (!book) return { ok: false, error: "This book could not be found in your library." };

    const { data: existing, error: existingError } = await ctx.supabase
      .from("notebooks")
      .select("id")
      .eq("user_id", ctx.user.id)
      .eq("kind", "book")
      .eq("book_id", parsed.data.bookId)
      .maybeSingle();
    if (existingError) return failure("notebooks.book.existing", existingError, "Could not open the book notebook. Try again.");
    if (existing?.id) return { ok: true, data: { notebookId: String(existing.id) } };

    const bookTitle = String(book.title);
    const name = truncate(`${bookTitle} — Notebook`, 80);
    const { data: created, error: createError } = await ctx.supabase
      .from("notebooks")
      .insert({
        user_id: ctx.user.id,
        title: name,
        description: book.author ? `Reading notes for ${bookTitle} by ${String(book.author)}.` : `Reading notes for ${bookTitle}.`,
        kind: "book",
        book_id: parsed.data.bookId,
        is_default: false,
      })
      .select("id")
      .single();

    if (createError) {
      if (createError.code === "23505") {
        const { data: raced } = await ctx.supabase
          .from("notebooks")
          .select("id")
          .eq("user_id", ctx.user.id)
          .eq("kind", "book")
          .eq("book_id", parsed.data.bookId)
          .maybeSingle();
        if (raced?.id) return { ok: true, data: { notebookId: String(raced.id) } };
      }
      return failure("notebooks.book.create", createError, "Could not open the book notebook. Try again.");
    }

    revalidateNotes(parsed.data.bookId);
    return { ok: true, data: { notebookId: String(created.id) } };
  } catch (error) {
    return failure("notebooks.book", error, "Could not open the book notebook. Try again.");
  }
}

export async function saveNoteAction(
  values: NoteFormValues,
): Promise<ActionResult<{ noteId: string }>> {
  const parsed = noteFormSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();
  if (!(await allowNoteWrite(ctx))) return { ok: false, error: RATE_LIMIT_MESSAGE };

  try {
    if (!(await verifyNotebook(ctx, parsed.data.notebookId))) {
      return { ok: false, error: "This notebook could not be found." };
    }

    const bookId = parsed.data.bookId || null;
    if (bookId) {
      const { data: book, error: bookError } = await ctx.supabase
        .from("books")
        .select("id")
        .eq("id", bookId)
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (bookError) return failure("notes.save.book", bookError, "Could not save this note. Try again.");
      if (!book) return { ok: false, error: "The selected book could not be found in your library." };
    }

    const payload = {
      notebook_id: parsed.data.notebookId,
      book_id: bookId,
      page_reference: parsed.data.pageNumber ? Number(parsed.data.pageNumber) : null,
      title: parsed.data.title,
      content: parsed.data.content,
      kind: parsed.data.kind,
      tags: parseTags(parsed.data.tagsInput),
      source_highlight_id: parsed.data.sourceHighlightId || null,
    };

    if (parsed.data.id) {
      const { data, error } = await ctx.supabase
        .from("notes")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("user_id", ctx.user.id)
        .select("id")
        .maybeSingle();
      if (error) return failure("notes.update", error, "Could not save this note. Try again.");
      if (!data) return { ok: false, error: "This note no longer exists." };
      revalidateNotes(bookId);
      return { ok: true, data: { noteId: String(data.id) } };
    }

    const { data, error } = await ctx.supabase
      .from("notes")
      .insert({ ...payload, user_id: ctx.user.id })
      .select("id")
      .single();
    if (error) return failure("notes.create", error, "Could not save this note. Try again.");

    const noteId = String(data.id);
    await logNoteAudit(ctx, "note.created", noteId);
    revalidateNotes(bookId);
    return { ok: true, data: { noteId } };
  } catch (error) {
    return failure("notes.save", error, "Could not save this note. Try again.");
  }
}

export async function deleteNoteAction(input: { id: string }): Promise<ActionResult> {
  const parsed = notebookIdSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("notes")
      .delete()
      .eq("id", parsed.data.id)
      .eq("user_id", ctx.user.id)
      .select("book_id")
      .maybeSingle();
    if (error) return failure("notes.delete", error, "Could not delete this note. Try again.");
    if (!data) return { ok: false, error: "This note was already removed." };

    revalidateNotes(data.book_id ? String(data.book_id) : null);
    return { ok: true };
  } catch (error) {
    return failure("notes.delete", error, "Could not delete this note. Try again.");
  }
}

export async function createQuickNoteAction(
  values: QuickNoteValues,
): Promise<ActionResult<{ noteId: string }>> {
  const parsed = quickNoteSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();
  if (!(await allowNoteWrite(ctx, "note.quick_create"))) return { ok: false, error: RATE_LIMIT_MESSAGE };

  try {
    if (!(await verifyNotebook(ctx, parsed.data.notebookId))) {
      return { ok: false, error: "Your default notebook could not be found. Open My Notes and create one." };
    }

    const { data, error } = await ctx.supabase
      .from("notes")
      .insert({
        user_id: ctx.user.id,
        notebook_id: parsed.data.notebookId,
        title: parsed.data.title,
        content: parsed.data.content,
        kind: "note",
        tags: parseTags(parsed.data.tagsInput),
      })
      .select("id")
      .single();
    if (error) return failure("notes.quickCreate", error, "Could not save this note. Try again.");

    const noteId = String(data.id);
    await logNoteAudit(ctx, "note.created", noteId);
    revalidateNotes();
    return { ok: true, data: { noteId } };
  } catch (error) {
    return failure("notes.quickCreate", error, "Could not save this note. Try again.");
  }
}

export async function saveHighlightAsNoteAction(input: {
  highlightId: string;
  notebookId: string;
}): Promise<ActionResult<{ noteId: string; existing: boolean }>> {
  const parsed = saveHighlightAsNoteSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    if (!(await verifyNotebook(ctx, parsed.data.notebookId))) {
      return { ok: false, error: "The destination notebook could not be found." };
    }

    const { data: existing, error: existingError } = await ctx.supabase
      .from("notes")
      .select("id")
      .eq("user_id", ctx.user.id)
      .eq("source_highlight_id", parsed.data.highlightId)
      .limit(1)
      .maybeSingle();
    if (existingError) return failure("notes.fromHighlight.existing", existingError, "Could not save this highlight. Try again.");
    if (existing?.id) {
      revalidateNotes();
      return { ok: true, data: { noteId: String(existing.id), existing: true } };
    }

    const { data: highlightData, error: highlightError } = await ctx.supabase
      .from("highlights")
      .select("*")
      .eq("id", parsed.data.highlightId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (highlightError) return failure("notes.fromHighlight.lookup", highlightError, "Could not save this highlight. Try again.");
    if (!highlightData) return { ok: false, error: "This highlight could not be found." };

    const highlight = highlightData as Highlight;
    const quoted = highlight.selected_text
      .split(/\r?\n/)
      .map((line) => `> ${line}`)
      .join("\n");
    const content = `${quoted}${highlight.note ? `\n\n**My note:** ${highlight.note}` : ""}`;

    const { data: created, error: createError } = await ctx.supabase
      .from("notes")
      .insert({
        user_id: ctx.user.id,
        notebook_id: parsed.data.notebookId,
        book_id: highlight.book_id,
        title: truncate(highlight.selected_text, 80) || "Saved highlight",
        content,
        kind: "highlight",
        page_reference: highlight.page_number,
        tags: highlight.tags,
        source_highlight_id: highlight.id,
      })
      .select("id")
      .single();
    if (createError) return failure("notes.fromHighlight.create", createError, "Could not save this highlight. Try again.");

    const noteId = String(created.id);
    await logNoteAudit(ctx, "note.created_from_highlight", noteId);
    revalidateNotes(highlight.book_id);
    return { ok: true, data: { noteId, existing: false } };
  } catch (error) {
    return failure("notes.fromHighlight", error, "Could not save this highlight. Try again.");
  }
}
