"use server";

import { revalidatePath } from "next/cache";
import {
  addBooksToCollectionSchema,
  collectionFormSchema,
  collectionIdSchema,
  collectionUpdateSchema,
  removeBooksFromCollectionSchema,
  type CollectionFormValues,
  type CollectionUpdateValues,
} from "@/lib/validation/books";
import type { ActionResult } from "@/types";
import { failure, getActionContext, sessionExpired, validationFailure } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";

function revalidateCollections() {
  revalidatePath("/collections");
  revalidatePath("/books");
  revalidatePath("/dashboard");
  revalidatePath("/", "layout");
}

async function logAudit(
  ctx: NonNullable<Awaited<ReturnType<typeof getActionContext>>>,
  action: string,
  entityId: string,
): Promise<void> {
  const { error } = await ctx.supabase.rpc("log_audit", {
    p_action: action,
    p_resource_type: "collection",
    p_resource_id: entityId,
    p_metadata: {},
  });
  if (error) reportServerError("collections.audit", error);
}

export async function createCollectionAction(
  values: CollectionFormValues,
): Promise<ActionResult<{ collectionId: string }>> {
  const parsed = collectionFormSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("collections")
      .insert({
        user_id: ctx.user.id,
        name: parsed.data.name,
        description: parsed.data.description,
        color: parsed.data.color,
      })
      .select("id")
      .single();

    if (error) {
      return failure("collections.create", error, "Could not create this collection. Try again.", {
        "23505": "You already have a collection with that name.",
      });
    }

    const collectionId = String(data.id);
    await logAudit(ctx, "collection.created", collectionId);
    revalidateCollections();
    return { ok: true, data: { collectionId } };
  } catch (error) {
    return failure("collections.create", error, "Could not create this collection. Try again.");
  }
}

export async function updateCollectionAction(values: CollectionUpdateValues): Promise<ActionResult> {
  const parsed = collectionUpdateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("collections")
      .update({
        name: parsed.data.name,
        description: parsed.data.description,
        color: parsed.data.color,
      })
      .eq("id", parsed.data.collectionId)
      .eq("user_id", ctx.user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      return failure("collections.update", error, "Could not update this collection. Try again.", {
        "23505": "You already have a collection with that name.",
      });
    }
    if (!data) return { ok: false, error: "This collection could not be found." };

    await logAudit(ctx, "collection.updated", parsed.data.collectionId);
    revalidateCollections();
    revalidatePath(`/collections/${parsed.data.collectionId}`);
    return { ok: true };
  } catch (error) {
    return failure("collections.update", error, "Could not update this collection. Try again.");
  }
}

export async function deleteCollectionAction(input: { collectionId: string }): Promise<ActionResult> {
  const parsed = collectionIdSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("collections")
      .delete()
      .eq("id", parsed.data.collectionId)
      .eq("user_id", ctx.user.id)
      .select("id")
      .maybeSingle();
    if (error) return failure("collections.delete", error, "Could not delete this collection. Try again.");
    if (!data) return { ok: false, error: "This collection could not be found." };

    await logAudit(ctx, "collection.deleted", parsed.data.collectionId);
    revalidateCollections();
    return { ok: true };
  } catch (error) {
    return failure("collections.delete", error, "Could not delete this collection. Try again.");
  }
}

export async function addBooksToCollectionAction(input: {
  collectionId: string;
  bookIds: string[];
}): Promise<ActionResult<{ added: number }>> {
  const parsed = addBooksToCollectionSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data: collection, error: collectionError } = await ctx.supabase
      .from("collections")
      .select("id")
      .eq("id", parsed.data.collectionId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (collectionError) return failure("collections.addBooks.collection", collectionError, "Could not update the collection. Try again.");
    if (!collection) return { ok: false, error: "This collection could not be found." };

    const rows = parsed.data.bookIds.map((bookId) => ({
      collection_id: parsed.data.collectionId,
      book_id: bookId,
      user_id: ctx.user.id,
    }));
    const { data, error } = await ctx.supabase
      .from("collection_books")
      .upsert(rows, { onConflict: "collection_id,book_id", ignoreDuplicates: true })
      .select("book_id");

    if (error) return failure("collections.addBooks", error, "Could not add the selected books. Try again.");

    await logAudit(ctx, "collection.books_added", parsed.data.collectionId);
    revalidateCollections();
    revalidatePath(`/collections/${parsed.data.collectionId}`);
    return { ok: true, data: { added: data?.length ?? 0 } };
  } catch (error) {
    return failure("collections.addBooks", error, "Could not add the selected books. Try again.");
  }
}

export async function removeBooksFromCollectionAction(input: {
  collectionId: string;
  bookIds: string[];
}): Promise<ActionResult<{ removed: number }>> {
  const parsed = removeBooksFromCollectionSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("collection_books")
      .delete()
      .eq("collection_id", parsed.data.collectionId)
      .eq("user_id", ctx.user.id)
      .in("book_id", parsed.data.bookIds)
      .select("book_id");
    if (error) return failure("collections.removeBooks", error, "Could not remove the selected books. Try again.");

    revalidateCollections();
    revalidatePath(`/collections/${parsed.data.collectionId}`);
    return { ok: true, data: { removed: data?.length ?? 0 } };
  } catch (error) {
    return failure("collections.removeBooks", error, "Could not remove the selected books. Try again.");
  }
}
