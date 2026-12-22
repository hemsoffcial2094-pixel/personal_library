"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FolderOpen, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { BOOK_COVER_COLOR_KEYS, COVER_COLORS, type BookCoverColor } from "@/lib/constants";
import { collectionFormSchema, type CollectionFormValues } from "@/lib/validation/books";
import { createCollectionAction, deleteCollectionAction, updateCollectionAction } from "@/server/actions/collections";
import type { CollectionWithCount } from "@/types";

function ColorPicker({
  value,
  onChange,
  disabled,
}: {
  value: BookCoverColor;
  onChange: (value: BookCoverColor) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Collection color">
      {BOOK_COVER_COLOR_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          title={COVER_COLORS[key].label}
          aria-label={`${COVER_COLORS[key].label} color`}
          aria-pressed={value === key}
          disabled={disabled}
          onClick={() => onChange(key)}
          className="size-7 rounded-full border-2 transition-transform hover:scale-110 disabled:opacity-50 aria-pressed:ring-2 aria-pressed:ring-primary/40"
          style={{ backgroundColor: COVER_COLORS[key].base, borderColor: COVER_COLORS[key].accent }}
        />
      ))}
    </div>
  );
}

export function CollectionsManager({ collections }: { collections: CollectionWithCount[] }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ mode: "create" } | { mode: "edit"; collection: CollectionWithCount } | null>(null);
  const [pending, setPending] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CollectionFormValues>({
    resolver: zodResolver(collectionFormSchema),
    defaultValues: { name: "", description: "", color: "umber" },
  });

  const watchedColor = watch("color");

  function openCreate() {
    reset({ name: "", description: "", color: "umber" });
    setDialog({ mode: "create" });
  }

  function openEdit(collection: CollectionWithCount) {
    reset({ name: collection.name, description: collection.description, color: collection.color });
    setDialog({ mode: "edit", collection });
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!dialog || pending) return;
    setPending(true);
    try {
      const result =
        dialog.mode === "create"
          ? await createCollectionAction(values)
          : await updateCollectionAction({ ...values, collectionId: dialog.collection.id });
      if (!result.ok) {
        toast.error(dialog.mode === "create" ? "Could not create this collection" : "Could not update this collection", {
          description: result.error,
        });
        return;
      }
      toast.success(dialog.mode === "create" ? "Collection created." : "Collection updated.");
      setDialog(null);
      router.refresh();
    } catch {
      toast.error("Could not save this collection", { description: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  });

  return (
    <div className="grid gap-5">
      <div className="flex justify-end">
        <Button onClick={openCreate} size="sm">
          <FolderPlus aria-hidden="true" />
          New collection
        </Button>
      </div>

      {collections.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No collections yet"
          description="Group books by theme, course or mood. A book can live in more than one collection."
          action={
            <Button size="sm" onClick={openCreate}>
              <FolderPlus aria-hidden="true" />
              Create a collection
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {collections.map((collection) => {
            const palette = COVER_COLORS[collection.color] ?? COVER_COLORS.umber;
            return (
              <li key={collection.id} className="flex flex-col rounded-xl border border-border bg-card p-5">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-1 grid size-10 shrink-0 place-items-center rounded-lg"
                    style={{ backgroundColor: palette.base, color: palette.ink }}
                    aria-hidden="true"
                  >
                    <FolderOpen className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/collections/${collection.id}`}
                      className="block truncate font-display text-2xl font-semibold leading-tight text-foreground outline-none hover:text-primary focus-visible:underline"
                    >
                      {collection.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {collection.book_count} {collection.book_count === 1 ? "book" : "books"}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 min-h-10 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {collection.description || "No description."}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/collections/${collection.id}`}>Open collection</Link>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(collection)}>
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
                  <ConfirmDialog
                    trigger={
                      <>
                        <Trash2 aria-hidden="true" />
                        Delete
                      </>
                    }
                    triggerVariant="ghost"
                    triggerSize="sm"
                    title={`Delete “${collection.name}”?`}
                    description="The collection is removed. The books inside it stay in your library."
                    confirmLabel="Delete collection"
                    destructive
                    onConfirm={async () => {
                      const result = await deleteCollectionAction({ collectionId: collection.id });
                      if (!result.ok) {
                        toast.error("Could not delete this collection", { description: result.error });
                        return false;
                      }
                      toast.success("Collection deleted.");
                      router.refresh();
                      return true;
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => (!open && !pending ? setDialog(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "edit" ? "Edit collection" : "New collection"}</DialogTitle>
            <DialogDescription>Give this collection a name, an optional description and a color.</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <div className="grid gap-2">
              <Label htmlFor="collection-name">Name</Label>
              <Input id="collection-name" placeholder="e.g. Philosophy" disabled={pending} aria-invalid={Boolean(errors.name) || undefined} {...register("name")} />
              <FieldError message={errors.name?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="collection-description">Description</Label>
              <Textarea
                id="collection-description"
                rows={3}
                placeholder="Optional. What belongs in this collection?"
                disabled={pending}
                aria-invalid={Boolean(errors.description) || undefined}
                {...register("description")}
              />
              <FieldError message={errors.description?.message} />
            </div>
            <div className="grid gap-2">
              <Label>Color</Label>
              <ColorPicker value={watchedColor as BookCoverColor} onChange={(value) => setValue("color", value, { shouldDirty: true })} disabled={pending} />
              <FieldError message={errors.color?.message} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                {pending ? "Saving…" : dialog?.mode === "edit" ? "Save changes" : "Create collection"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
