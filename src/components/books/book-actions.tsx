"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Bookmark, BookOpen, Check, FolderPlus, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { BOOK_COVER_COLOR_KEYS, COVER_COLORS, GENRE_SUGGESTIONS, type BookCoverColor } from "@/lib/constants";
import { bookUpdateSchema } from "@/lib/validation/books";
import { z } from "zod";
import { deleteBookAction, setFavoriteAction, updateBookAction } from "@/server/actions/books";
import { addBooksToCollectionAction, removeBooksFromCollectionAction } from "@/server/actions/collections";
import { openBookNotebookAction } from "@/server/actions/notes";
import type { BookWithProgress } from "@/types";

type EditFormValues = z.infer<typeof bookUpdateSchema>;

export function BookActions({
  book,
  collections,
  notebookId,
}: {
  book: BookWithProgress;
  collections: { id: string; name: string }[];
  notebookId: string | null;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [favoritePending, setFavoritePending] = useState(false);
  const [notebookPending, setNotebookPending] = useState(false);
  const [collectionPending, setCollectionPending] = useState(false);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EditFormValues>({
    resolver: zodResolver(bookUpdateSchema),
    defaultValues: {
      bookId: book.id,
      title: book.title,
      author: book.author,
      description: book.description,
      genre: book.genre,
      publishedYear: book.published_year,
      coverColor: book.cover_color,
    },
  });

  const watchedColor = watch("coverColor");

  async function toggleFavorite() {
    setFavoritePending(true);
    try {
      const result = await setFavoriteAction({ bookId: book.id, isFavorite: !book.is_favorite });
      if (!result.ok) {
        toast.error("Could not update favorites", { description: result.error });
        return;
      }
      toast.success(book.is_favorite ? "Removed from favorites." : "Added to favorites.");
      router.refresh();
    } catch {
      toast.error("Could not update favorites", { description: "Check your connection and try again." });
    } finally {
      setFavoritePending(false);
    }
  }

  async function openNotebook() {
    setNotebookPending(true);
    try {
      if (notebookId) {
        router.push(`/notes?notebook=${notebookId}`);
        return;
      }
      const result = await openBookNotebookAction({ bookId: book.id });
      if (!result.ok || !result.data) {
        toast.error("Could not open the notebook", { description: result.error });
        setNotebookPending(false);
        return;
      }
      router.push(`/notes?notebook=${result.data.notebookId}`);
    } catch {
      toast.error("Could not open the notebook", { description: "Check your connection and try again." });
      setNotebookPending(false);
    }
  }

  async function toggleCollection(collectionId: string, checked: boolean) {
    setCollectionPending(true);
    try {
      const result = checked
        ? await addBooksToCollectionAction({ collectionId, bookIds: [book.id] })
        : await removeBooksFromCollectionAction({ collectionId, bookIds: [book.id] });
      if (!result.ok) {
        toast.error("Could not update collections", { description: result.error });
        return;
      }
      router.refresh();
    } catch {
      toast.error("Could not update collections", { description: "Check your connection and try again." });
    } finally {
      setCollectionPending(false);
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const result = await updateBookAction(values);
      if (!result.ok) {
        toast.error("Could not save your changes", { description: result.error });
        return;
      }
      toast.success("Book details updated.");
      setEditOpen(false);
      router.refresh();
    } catch {
      toast.error("Could not save your changes", { description: "Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  });

  const currentCollectionIds = new Set(book.collection_ids ?? []);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Button asChild size="lg">
          <Link href={`/read/${book.id}`}>
            <BookOpen aria-hidden="true" />
            {book.progress?.percent_complete ? "Continue reading" : "Start reading"}
          </Link>
        </Button>
        <Button variant="outline" size="lg" onClick={() => void toggleFavorite()} loading={favoritePending} aria-pressed={book.is_favorite}>
          <Bookmark className={book.is_favorite ? "fill-current text-primary" : undefined} aria-hidden="true" />
          {book.is_favorite ? "Favorited" : "Favorite"}
        </Button>
        <Button variant="outline" size="lg" onClick={() => void openNotebook()} loading={notebookPending}>
          <NotebookPen aria-hidden="true" />
          Notebook
        </Button>
        <Button variant="outline" size="lg" onClick={() => setEditOpen(true)}>
          <Pencil aria-hidden="true" />
          Edit details
        </Button>
        <ConfirmDialog
          trigger={
            <>
              <Trash2 aria-hidden="true" />
              Delete
            </>
          }
          triggerVariant="ghost"
          triggerSize="lg"
          title={`Delete “${book.title}”?`}
          description="This permanently deletes the book, its PDF, its progress, bookmarks, highlights and notes attached to it. This cannot be undone."
          confirmLabel="Delete book"
          destructive
          onConfirm={async () => {
            const result = await deleteBookAction({ bookId: book.id });
            if (!result.ok) {
              toast.error("Could not delete this book", { description: result.error });
              return false;
            }
            toast.success("Book deleted.");
            router.push("/books");
            router.refresh();
            return true;
          }}
        />
      </div>

      <Dialog open={editOpen} onOpenChange={(open) => (!saving ? setEditOpen(open) : undefined)}>
        <DialogTrigger asChild>
          <span className="hidden" />
        </DialogTrigger>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit book details</DialogTitle>
            <DialogDescription>The PDF file stays the same. Only the details and cover color change.</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <div className="grid gap-2">
              <Label htmlFor="edit-title">Title</Label>
              <Input id="edit-title" disabled={saving} aria-invalid={Boolean(errors.title) || undefined} {...register("title")} />
              <FieldError message={errors.title?.message} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="edit-author">Author</Label>
                <Input id="edit-author" disabled={saving} aria-invalid={Boolean(errors.author) || undefined} {...register("author")} />
                <FieldError message={errors.author?.message} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-year">Published year</Label>
                <Input
                  id="edit-year"
                  type="number"
                  min={1}
                  max={2100}
                  placeholder="Optional"
                  disabled={saving}
                  aria-invalid={Boolean(errors.publishedYear) || undefined}
                  {...register("publishedYear", {
                    setValueAs: (value) => (value === "" || value === null ? null : Number(value)),
                  })}
                />
                <FieldError message={errors.publishedYear?.message} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-genre">Genre</Label>
                <Input id="edit-genre" list="edit-genre-suggestions" disabled={saving} aria-invalid={Boolean(errors.genre) || undefined} {...register("genre")} />
                <datalist id="edit-genre-suggestions">
                  {GENRE_SUGGESTIONS.map((genre) => (
                    <option key={genre} value={genre} />
                  ))}
                </datalist>
                <FieldError message={errors.genre?.message} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-cover">Cover color</Label>
                <Select value={watchedColor} onValueChange={(value) => setValue("coverColor", value as BookCoverColor, { shouldDirty: true })} disabled={saving}>
                  <SelectTrigger id="edit-cover">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BOOK_COVER_COLOR_KEYS.map((key) => (
                      <SelectItem key={key} value={key}>
                        <span className="inline-flex items-center gap-2">
                          <span className="size-3 rounded-full" style={{ backgroundColor: COVER_COLORS[key].base }} aria-hidden="true" />
                          {COVER_COLORS[key].label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea id="edit-description" rows={3} disabled={saving} aria-invalid={Boolean(errors.description) || undefined} {...register("description")} />
              <FieldError message={errors.description?.message} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="rounded-xl border border-border bg-card p-4">
        <p className="eyebrow mb-3 flex items-center gap-2">
          <FolderPlus className="size-3.5" aria-hidden="true" />
          Collections
        </p>
        {collections.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You have no collections yet.{" "}
            <Link href="/collections" className="font-medium text-primary underline-offset-4 hover:underline">
              Create one
            </Link>
            .
          </p>
        ) : (
          <ul className="grid gap-2">
            {collections.map((collection) => {
              const checked = currentCollectionIds.has(collection.id);
              return (
                <li key={collection.id}>
                  <label className="flex cursor-pointer items-center gap-3 text-sm text-foreground">
                    <Checkbox
                      checked={checked}
                      disabled={collectionPending}
                      onCheckedChange={(value) => void toggleCollection(collection.id, value === true)}
                      aria-label={`${checked ? "Remove from" : "Add to"} ${collection.name}`}
                    />
                    <span className="flex-1 truncate">{collection.name}</span>
                    {checked ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : null}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
