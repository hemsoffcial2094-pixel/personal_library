"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BookOpen,
  Download,
  Eye,
  FilePlus2,
  FolderPlus,
  NotebookPen,
  Pencil,
  PencilLine,
  Save,
  Trash2,
} from "lucide-react";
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
import { FieldError, FieldHint, Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MarkdownPreview } from "@/components/shared/markdown-preview";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { noteFormSchema, notebookFormSchema, type NoteFormValues, type NotebookFormValues } from "@/lib/validation/notes";
import { formatRelativeDay } from "@/lib/format";
import { truncate } from "@/lib/utils";
import {
  createNotebookAction,
  deleteNoteAction,
  deleteNotebookAction,
  saveNoteAction,
  updateNotebookAction,
} from "@/server/actions/notes";
import type { NoteWithMeta, NotebookWithMeta } from "@/types";

function formatTags(tags: string[]): string {
  return tags.map((tag) => `#${tag}`).join(", ");
}

export function NotebookWorkspace({
  notebooks,
  notes,
  books,
  defaultNotebookId,
  initialNotebookId,
  initialNoteId,
}: {
  notebooks: NotebookWithMeta[];
  notes: NoteWithMeta[];
  books: { id: string; title: string; author: string }[];
  defaultNotebookId: string;
  initialNotebookId?: string;
  initialNoteId?: string;
}) {
  const router = useRouter();
  const notebookIds = useMemo(() => new Set(notebooks.map((notebook) => notebook.id)), [notebooks]);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string>(
    initialNotebookId && notebookIds.has(initialNotebookId) ? initialNotebookId : defaultNotebookId,
  );
  const [selectedNoteId, setSelectedNoteId] = useState<string>(initialNoteId ?? "");
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notebookDialog, setNotebookDialog] = useState<{ mode: "create" } | { mode: "edit"; notebook: NotebookWithMeta } | null>(null);
  const [notebookSaving, setNotebookSaving] = useState(false);

  useEffect(() => {
    if (initialNotebookId && notebookIds.has(initialNotebookId)) setSelectedNotebookId(initialNotebookId);
  }, [initialNotebookId, notebookIds]);

  useEffect(() => {
    if (initialNoteId) {
      setSelectedNoteId(initialNoteId);
      setCreating(false);
    }
  }, [initialNoteId]);

  const selectedNotebook = notebooks.find((notebook) => notebook.id === selectedNotebookId) ?? notebooks[0];
  const notebookNotes = useMemo(
    () => notes.filter((note) => note.notebook_id === selectedNotebook?.id),
    [notes, selectedNotebook?.id],
  );
  const selectedNote = useMemo(
    () => notebookNotes.find((note) => note.id === selectedNoteId) ?? null,
    [notebookNotes, selectedNoteId],
  );

  const noteForm = useForm<NoteFormValues>({
    resolver: zodResolver(noteFormSchema),
    defaultValues: {
      id: undefined,
      notebookId: selectedNotebook?.id ?? defaultNotebookId,
      bookId: "",
      pageNumber: "",
      title: "",
      content: "",
      kind: "note",
      tagsInput: "",
      sourceHighlightId: undefined,
    },
  });

  const notebookForm = useForm<NotebookFormValues>({
    resolver: zodResolver(notebookFormSchema),
    defaultValues: { name: "", description: "", kind: "general", bookId: "" },
  });

  useEffect(() => {
    if (creating) {
      noteForm.reset({
        id: undefined,
        notebookId: selectedNotebook?.id ?? defaultNotebookId,
        bookId: selectedNotebook?.book_id ?? "",
        pageNumber: "",
        title: "",
        content: "",
        kind: "note",
        tagsInput: "",
        sourceHighlightId: undefined,
      });
      setPreview(false);
    } else if (selectedNote) {
      noteForm.reset({
        id: selectedNote.id,
        notebookId: selectedNote.notebook_id,
        bookId: selectedNote.book_id ?? "",
        pageNumber: selectedNote.page_number ? String(selectedNote.page_number) : "",
        title: selectedNote.title,
        content: selectedNote.content,
        kind: selectedNote.kind,
        tagsInput: formatTags(selectedNote.tags),
        sourceHighlightId: selectedNote.source_highlight_id ?? undefined,
      });
      setPreview(false);
    }
  }, [creating, selectedNote, selectedNotebook?.id, selectedNotebook?.book_id, defaultNotebookId, noteForm]);

  const notebookKind = notebookForm.watch("kind");
  const watchedTitle = noteForm.watch("title");
  const watchedContent = noteForm.watch("content");
  const watchedKind = noteForm.watch("kind");
  const watchedNotebookId = noteForm.watch("notebookId");
  const watchedBookId = noteForm.watch("bookId");

  function selectNotebook(id: string) {
    setSelectedNotebookId(id);
    setSelectedNoteId("");
    setCreating(false);
    router.push(`/notes?notebook=${id}`);
  }

  function selectNote(id: string) {
    setSelectedNoteId(id);
    setCreating(false);
    router.push(`/notes?notebook=${selectedNotebook?.id ?? defaultNotebookId}&note=${id}`);
  }

  function startNewNote() {
    setSelectedNoteId("");
    setCreating(true);
    router.push(`/notes?notebook=${selectedNotebook?.id ?? defaultNotebookId}`);
  }

  const onSaveNote = noteForm.handleSubmit(async (values) => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveNoteAction(values);
      if (!result.ok || !result.data) {
        toast.error("Could not save this note", { description: result.error });
        return;
      }
      const noteId = result.data.noteId;
      toast.success(values.id ? "Note saved." : "Note created.");
      setCreating(false);
      setSelectedNoteId(noteId);
      router.push(`/notes?notebook=${values.notebookId}&note=${noteId}`);
      router.refresh();
    } catch {
      toast.error("Could not save this note", { description: "Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  });

  async function handleDeleteNote() {
    if (!selectedNote) return;
    setDeleting(true);
    try {
      const result = await deleteNoteAction({ id: selectedNote.id });
      if (!result.ok) {
        toast.error("Could not delete this note", { description: result.error });
        return;
      }
      toast.success("Note deleted.");
      const notebookId = selectedNotebook?.id ?? defaultNotebookId;
      setSelectedNoteId("");
      router.push(`/notes?notebook=${notebookId}`);
      router.refresh();
    } catch {
      toast.error("Could not delete this note", { description: "Check your connection and try again." });
    } finally {
      setDeleting(false);
    }
  }

  function openNotebookDialog(mode: { mode: "create" } | { mode: "edit"; notebook: NotebookWithMeta }) {
    if (mode.mode === "create") {
      notebookForm.reset({ name: "", description: "", kind: "general", bookId: "" });
    } else {
      notebookForm.reset({
        name: mode.notebook.name,
        description: mode.notebook.description,
        kind: mode.notebook.kind,
        bookId: mode.notebook.book_id ?? "",
      });
    }
    setNotebookDialog(mode);
  }

  const onSaveNotebook = notebookForm.handleSubmit(async (values) => {
    if (!notebookDialog || notebookSaving) return;
    setNotebookSaving(true);
    try {
      if (notebookDialog.mode === "create") {
        const result = await createNotebookAction(values);
        if (!result.ok || !result.data) {
          toast.error("Could not create this notebook", { description: result.error });
          return;
        }
        toast.success("Notebook created.");
        setNotebookDialog(null);
        selectNotebook(result.data.notebookId);
        router.refresh();
      } else {
        const result = await updateNotebookAction({
          notebookId: notebookDialog.notebook.id,
          name: values.name,
          description: values.description,
        });
        if (!result.ok) {
          toast.error("Could not update this notebook", { description: result.error });
          return;
        }
        toast.success("Notebook updated.");
        setNotebookDialog(null);
        router.refresh();
      }
    } catch {
      toast.error("Could not save this notebook", { description: "Check your connection and try again." });
    } finally {
      setNotebookSaving(false);
    }
  });

  const activeNotebookId = selectedNotebook?.id ?? defaultNotebookId;

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_280px_1fr] xl:grid-cols-[240px_300px_1fr]">
      {/* Notebooks */}
      <aside aria-label="Notebooks" className="rounded-xl border border-border bg-card p-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <p className="eyebrow">Notebooks</p>
          <Button variant="ghost" size="icon-sm" onClick={() => openNotebookDialog({ mode: "create" })} aria-label="New notebook" title="New notebook">
            <FolderPlus aria-hidden="true" />
          </Button>
        </div>
        <ul className="grid gap-1">
          {notebooks.map((notebook) => {
            const active = notebook.id === activeNotebookId;
            return (
              <li key={notebook.id}>
                <button
                  type="button"
                  onClick={() => selectNotebook(notebook.id)}
                  aria-current={active ? "true" : undefined}
                  className={[
                    "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                    active ? "bg-primary/12 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  ].join(" ")}
                >
                  <NotebookPen className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{notebook.name}</span>
                    <span className="mt-0.5 block text-[11px] opacity-80">
                      {notebook.kind === "book" ? notebook.book_title ?? "Book notebook" : "General"} · {notebook.note_count}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {selectedNotebook ? (
          <div className="mt-3 grid gap-2 border-t border-border pt-3">
            <p className="px-1 text-xs leading-relaxed text-muted-foreground">
              {selectedNotebook.description || "No description."}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="outline" size="sm" onClick={() => openNotebookDialog({ mode: "edit", notebook: selectedNotebook })}>
                <Pencil aria-hidden="true" />
                Edit
              </Button>
              {!selectedNotebook.is_default ? (
                <ConfirmDialog
                  trigger={
                    <>
                      <Trash2 aria-hidden="true" />
                      Delete
                    </>
                  }
                  triggerVariant="ghost"
                  triggerSize="sm"
                  title={`Delete “${selectedNotebook.name}”?`}
                  description="Every note in this notebook is permanently deleted. This cannot be undone."
                  confirmLabel="Delete notebook"
                  destructive
                  onConfirm={async () => {
                    const result = await deleteNotebookAction({ id: selectedNotebook.id });
                    if (!result.ok) {
                      toast.error("Could not delete this notebook", { description: result.error });
                      return false;
                    }
                    toast.success("Notebook deleted.");
                    setSelectedNotebookId(defaultNotebookId);
                    setSelectedNoteId("");
                    router.push(`/notes?notebook=${defaultNotebookId}`);
                    router.refresh();
                    return true;
                  }}
                />
              ) : null}
            </div>
            <Button asChild variant="ghost" size="sm" className="w-fit">
              <a href={`/api/export/notes?notebookId=${activeNotebookId}`} download>
                <Download aria-hidden="true" />
                Export Markdown
              </a>
            </Button>
          </div>
        ) : null}
      </aside>

      {/* Notes in the selected notebook */}
      <section aria-label="Notes" className="rounded-xl border border-border bg-card p-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <p className="eyebrow">{notebookNotes.length} {notebookNotes.length === 1 ? "note" : "notes"}</p>
          <Button variant="warm" size="sm" onClick={startNewNote}>
            <FilePlus2 aria-hidden="true" />
            New note
          </Button>
        </div>
        {notebookNotes.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm leading-relaxed text-muted-foreground">
            {creating ? "Write your first note on the right." : "No notes in this notebook yet."}
          </p>
        ) : (
          <ul className="grid max-h-[65vh] gap-1.5 overflow-y-auto pr-0.5">
            {notebookNotes.map((note) => {
              const active = !creating && note.id === selectedNoteId;
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => selectNote(note.id)}
                    aria-current={active ? "true" : undefined}
                    className={[
                      "w-full rounded-lg border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                      active ? "border-primary/40 bg-primary/10" : "border-transparent hover:bg-accent",
                    ].join(" ")}
                  >
                    <span className="block truncate text-sm font-medium text-foreground">{note.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {note.kind === "quotation" ? "Quotation" : note.kind === "highlight" ? "Highlight" : "Note"}
                      {note.page_number ? ` · p. ${note.page_number}` : ""} · {formatRelativeDay(note.updated_at)}
                    </span>
                    {note.content ? (
                      <span className="mt-1 block truncate text-xs text-muted-foreground">{truncate(note.content.replace(/[#>*`_-]/g, " "), 70)}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Editor */}
      <section aria-label="Note editor" className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
        {!creating && !selectedNote ? (
          <div className="grid min-h-72 place-items-center px-4 text-center">
            <div>
              <span className="mx-auto grid size-12 place-items-center rounded-full border border-primary/20 bg-primary/10 text-primary">
                <NotebookPen className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold leading-tight text-foreground">Choose a note or start a new one</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Notes support a small Markdown set: headings, bold, italic, lists, quotes, links and code.
              </p>
              <Button className="mt-5" size="sm" onClick={startNewNote}>
                <FilePlus2 aria-hidden="true" />
                New note
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSaveNote} className="grid gap-4" noValidate>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow mb-1">{creating ? "New note" : "Editing note"}</p>
                <h2 className="font-display text-2xl font-semibold leading-tight text-foreground">
                  {creating ? "Write something worth keeping" : truncate(selectedNote?.title || "Untitled", 48)}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setPreview((value) => !value)} aria-pressed={preview}>
                  {preview ? <PencilLine aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  {preview ? "Write" : "Preview"}
                </Button>
                <Button type="submit" size="sm" loading={saving}>
                  <Save aria-hidden="true" />
                  {saving ? "Saving…" : creating ? "Create note" : "Save note"}
                </Button>
                {!creating && selectedNote ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => void handleDeleteNote()} disabled={saving || deleting}>
                    <Trash2 aria-hidden="true" />
                    {deleting ? "Deleting…" : "Delete"}
                  </Button>
                ) : null}
              </div>
            </div>

            {preview ? (
              <div className="min-h-72 rounded-lg border border-border bg-background/50 p-4">
                <h3 className="font-display text-2xl font-semibold text-foreground">{watchedTitle || "Untitled note"}</h3>
                <MarkdownPreview content={watchedContent} className="mt-3" />
              </div>
            ) : (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="note-title">Title</Label>
                  <Input id="note-title" placeholder="A clear title" disabled={saving} aria-invalid={Boolean(noteForm.formState.errors.title) || undefined} {...noteForm.register("title")} />
                  <FieldError message={noteForm.formState.errors.title?.message} />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="note-notebook">Notebook</Label>
                    <Select
                      value={watchedNotebookId}
                      onValueChange={(value) => noteForm.setValue("notebookId", value, { shouldValidate: true })}
                      disabled={saving}
                    >
                      <SelectTrigger id="note-notebook">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {notebooks.map((notebook) => (
                          <SelectItem key={notebook.id} value={notebook.id}>
                            {notebook.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError message={noteForm.formState.errors.notebookId?.message} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="note-kind">Type</Label>
                    <Select
                      value={watchedKind}
                      onValueChange={(value) => noteForm.setValue("kind", value as NoteFormValues["kind"], { shouldValidate: true })}
                      disabled={saving}
                    >
                      <SelectTrigger id="note-kind">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="note">Note</SelectItem>
                        <SelectItem value="quotation">Quotation</SelectItem>
                        <SelectItem value="highlight">Highlight</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="note-book">Related book</Label>
                    <Select
                      value={watchedBookId || "none"}
                      onValueChange={(value) => noteForm.setValue("bookId", value === "none" ? "" : value, { shouldValidate: true })}
                      disabled={saving}
                    >
                      <SelectTrigger id="note-book">
                        <SelectValue placeholder="No book" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No book</SelectItem>
                        {books.map((book) => (
                          <SelectItem key={book.id} value={book.id}>
                            {truncate(book.title, 42)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError message={noteForm.formState.errors.bookId?.message} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="note-page">Page</Label>
                    <Input
                      id="note-page"
                      type="number"
                      min={1}
                      max={200000}
                      placeholder="Optional"
                      disabled={saving}
                      aria-invalid={Boolean(noteForm.formState.errors.pageNumber) || undefined}
                      {...noteForm.register("pageNumber")}
                    />
                    <FieldError message={noteForm.formState.errors.pageNumber?.message} />
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="note-content">Content</Label>
                  <Textarea
                    id="note-content"
                    rows={12}
                    placeholder="Write in Markdown. Use > for quotations, ## for headings, - for lists."
                    disabled={saving}
                    className="min-h-56 font-sans leading-relaxed"
                    aria-invalid={Boolean(noteForm.formState.errors.content) || undefined}
                    {...noteForm.register("content")}
                  />
                  <FieldError message={noteForm.formState.errors.content?.message} />
                  <FieldHint>Markdown preview is available with the Preview button.</FieldHint>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="note-tags">Tags</Label>
                  <Input
                    id="note-tags"
                    placeholder="e.g. attention, memory, #favorite"
                    disabled={saving}
                    aria-invalid={Boolean(noteForm.formState.errors.tagsInput) || undefined}
                    {...noteForm.register("tagsInput")}
                  />
                  <FieldError message={noteForm.formState.errors.tagsInput?.message} />
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNote?.book_id && selectedNote.page_number && selectedNote.book_id ? (
                      <Badge variant="outline" className="gap-1">
                        <BookOpen className="size-3" aria-hidden="true" />
                        Page {selectedNote.page_number}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </form>
        )}
      </section>

      <Dialog open={Boolean(notebookDialog)} onOpenChange={(open) => (!open && !notebookSaving ? setNotebookDialog(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{notebookDialog?.mode === "edit" ? "Edit notebook" : "New notebook"}</DialogTitle>
            <DialogDescription>
              A book notebook is linked to one book and can hold its reading notes. A general notebook is not tied to any book.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSaveNotebook} className="grid gap-4" noValidate>
            <div className="grid gap-2">
              <Label htmlFor="notebook-name">Name</Label>
              <Input id="notebook-name" placeholder="e.g. Research Notebook" disabled={notebookSaving} aria-invalid={Boolean(notebookForm.formState.errors.name) || undefined} {...notebookForm.register("name")} />
              <FieldError message={notebookForm.formState.errors.name?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="notebook-description">Description</Label>
              <Textarea id="notebook-description" rows={2} placeholder="Optional" disabled={notebookSaving} {...notebookForm.register("description")} />
              <FieldError message={notebookForm.formState.errors.description?.message} />
            </div>
            {notebookDialog?.mode === "create" ? (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="notebook-kind">Type</Label>
                  <Select
                    value={notebookKind}
                    onValueChange={(value) => notebookForm.setValue("kind", value as NotebookFormValues["kind"], { shouldValidate: true })}
                    disabled={notebookSaving}
                  >
                    <SelectTrigger id="notebook-kind">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general">General notebook</SelectItem>
                      <SelectItem value="book">For one book</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {notebookKind === "book" ? (
                  <div className="grid gap-2">
                    <Label htmlFor="notebook-book">Book</Label>
                    <Select
                      value={notebookForm.watch("bookId") || "none"}
                      onValueChange={(value) => notebookForm.setValue("bookId", value === "none" ? "" : value, { shouldValidate: true })}
                      disabled={notebookSaving}
                    >
                      <SelectTrigger id="notebook-book">
                        <SelectValue placeholder="Choose a book" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Choose a book</SelectItem>
                        {books.map((book) => (
                          <SelectItem key={book.id} value={book.id}>
                            {truncate(book.title, 42)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError message={notebookForm.formState.errors.bookId?.message} />
                  </div>
                ) : null}
              </>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNotebookDialog(null)} disabled={notebookSaving}>
                Cancel
              </Button>
              <Button type="submit" loading={notebookSaving}>
                {notebookSaving ? "Saving…" : notebookDialog?.mode === "edit" ? "Save changes" : "Create notebook"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
