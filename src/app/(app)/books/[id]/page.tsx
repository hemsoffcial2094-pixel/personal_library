import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bookmark, CalendarDays, FileText, Highlighter, NotebookPen, Quote, StickyNote } from "lucide-react";
import { BookCover } from "@/components/books/book-cover";
import { BookActions } from "@/components/books/book-actions";
import { DownloadPdfButton } from "@/components/books/book-detail-meta";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress as ProgressBar } from "@/components/ui/checkbox";
import { MarkdownPreview } from "@/components/shared/markdown-preview";
import { getBookById, getCollections } from "@/server/books/queries";
import { getBookmarksForUser, getHighlightsForUser, getNotesWithMeta } from "@/server/notebooks/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { formatDate, formatFileSize, formatPercent, formatRelativeDay } from "@/lib/format";
import { uuidSchema } from "@/lib/validation/books";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return { title: "Book not found" };
  const { supabase, user } = await requireOnboardedUser();
  const book = await getBookById(supabase, user.id, id);
  if (!book) return { title: "Book not found" };
  return { title: book.title, description: `${book.title}${book.author ? ` by ${book.author}` : ""} in your LIBRARY.` };
}

export default async function BookDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const { supabase, user, profile } = await requireOnboardedUser();
  const book = await getBookById(supabase, user.id, id);
  if (!book) notFound();

  const [collections, bookmarks, highlights, notes, notebookResult] = await Promise.all([
    getCollections(supabase, user.id),
    getBookmarksForUser(supabase, user.id, id),
    getHighlightsForUser(supabase, user.id, id),
    getNotesWithMeta(supabase, user.id),
    supabase.from("notebooks").select("id").eq("user_id", user.id).eq("book_id", id).maybeSingle(),
  ]);

  const bookNotes = notes.filter((note) => note.book_id === id);
  const notebookId = notebookResult.data?.id ? String(notebookResult.data.id) : null;
  const progress = book.progress;
  const percent = progress?.percent_complete ?? 0;

  return (
    <div className="grid w-full gap-7">
      <div>
        <Link
          href="/books"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to my books
        </Link>
      </div>

      <section className="grid gap-7 lg:grid-cols-[280px_1fr] xl:grid-cols-[320px_1fr]">
        <div className="mx-auto w-full max-w-[260px] lg:mx-0 lg:max-w-none">
          <BookCover book={book} size="lg" priority />
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge variant="amber">
              {book.status === "completed" ? "Completed" : book.status === "reading" ? "Reading" : "Not started"}
            </Badge>
            {book.is_favorite ? <Badge variant="outline">Favorite</Badge> : null}
            {book.genre ? <Badge variant="outline">{book.genre}</Badge> : null}
          </div>
          <dl className="mt-5 grid gap-2.5 rounded-xl border border-border bg-card p-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <FileText className="size-3.5" aria-hidden="true" />
                PDF
              </dt>
              <dd className="text-foreground">
                {book.page_count} {book.page_count === 1 ? "page" : "pages"} · {formatFileSize(book.file_size)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                Added
              </dt>
              <dd className="text-foreground">{formatDate(book.created_at, { timeZone: profile.timezone })}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <Bookmark className="size-3.5" aria-hidden="true" />
                Last opened
              </dt>
              <dd className="text-foreground">{formatRelativeDay(book.last_opened_at, profile.timezone)}</dd>
            </div>
            {book.published_year ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Published</dt>
                <dd className="text-foreground">{book.published_year}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <div>
            <p className="eyebrow mb-2">In your library</p>
            <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-5xl">
              {book.title}
            </h1>
            <p className="mt-2 text-base text-muted-foreground">{book.author || "Unknown author"}</p>
          </div>

          {progress ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Reading progress</span>
                <span className="font-medium tabular-nums text-foreground">
                  {formatPercent(percent)} · page {Math.max(1, progress.current_page)} of {book.page_count}
                </span>
              </div>
              <ProgressBar value={percent} aria-label={`Reading progress ${formatPercent(percent)}`} />
              <p className="mt-2 text-xs text-muted-foreground">
                {progress.last_read_at
                  ? `Last read ${formatRelativeDay(progress.last_read_at, profile.timezone).toLowerCase()}`
                  : "Not opened yet"}
                {progress.finished_at ? ` · Finished ${formatDate(progress.finished_at, { timeZone: profile.timezone })}` : ""}
              </p>
            </div>
          ) : null}

          <BookActions
            book={book}
            collections={collections.map((collection) => ({ id: collection.id, name: collection.name }))}
            notebookId={notebookId}
          />
          <DownloadPdfButton bookId={book.id} />

          {book.description ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-2xl">About this book</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground text-pretty">{book.description}</p>
              </CardContent>
            </Card>
          ) : null}

          <section className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <Highlighter className="size-5 text-primary" aria-hidden="true" />
                  Highlights
                  <span className="text-base font-normal text-muted-foreground">({highlights.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {highlights.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No highlights yet. Open the reader and select text to make your first one.</p>
                ) : (
                  <>
                    {highlights.slice(0, 4).map((highlight) => (
                      <Link
                        key={highlight.id}
                        href={`/read/${book.id}?page=${highlight.page_number}`}
                        className="block rounded-lg border border-border bg-background/50 p-3 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <p className="line-clamp-2 font-display text-base italic leading-snug text-foreground">“{highlight.selected_text}”</p>
                        <p className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                          Page {highlight.page_number}
                          {highlight.tags.length > 0 ? <span>· {highlight.tags.map((tag) => `#${tag}`).join(" ")}</span> : null}
                        </p>
                      </Link>
                    ))}
                    {highlights.length > 4 ? (
                      <Link href="/highlights" className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                        View all highlights
                      </Link>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <NotebookPen className="size-5 text-primary" aria-hidden="true" />
                  Notes
                  <span className="text-base font-normal text-muted-foreground">({bookNotes.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {bookNotes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No notes for this book yet. Use the Notebook button to open its notebook.
                  </p>
                ) : (
                  <>
                    {bookNotes.slice(0, 3).map((note) => (
                      <Link
                        key={note.id}
                        href={`/notes?notebook=${note.notebook_id}&note=${note.id}`}
                        className="block rounded-lg border border-border bg-background/50 p-3 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <p className="truncate text-sm font-medium text-foreground">{note.title}</p>
                        <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          <MarkdownPreview content={note.content} className="text-xs text-muted-foreground" />
                        </div>
                      </Link>
                    ))}
                    {bookNotes.length > 3 && notebookId ? (
                      <Link href={`/notes?notebook=${notebookId}`} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                        Open the notebook
                      </Link>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <Bookmark className="size-5 text-primary" aria-hidden="true" />
                  Bookmarks
                  <span className="text-base font-normal text-muted-foreground">({bookmarks.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                {bookmarks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No bookmarks yet. Press B in the reader to add one.</p>
                ) : (
                  bookmarks.slice(0, 5).map((bookmark) => (
                    <Link
                      key={bookmark.id}
                      href={`/read/${book.id}?page=${bookmark.page_number}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/50 px-3 py-2 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <span className="min-w-0 truncate text-foreground">{bookmark.label}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">Page {bookmark.page_number}</span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <Quote className="size-5 text-primary" aria-hidden="true" />
                  Margin notes
                  <span className="text-base font-normal text-muted-foreground">
                    ({highlights.filter((highlight) => highlight.note.trim()).length})
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                {highlights.filter((highlight) => highlight.note.trim()).length === 0 ? (
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <StickyNote className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    Notes attached to highlights appear here.
                  </p>
                ) : (
                  highlights
                    .filter((highlight) => highlight.note.trim())
                    .slice(0, 4)
                    .map((highlight) => (
                      <Link
                        key={highlight.id}
                        href={`/read/${book.id}?page=${highlight.page_number}`}
                        className="block rounded-lg border border-border bg-background/50 p-3 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <p className="whitespace-pre-line text-foreground">{highlight.note}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">Page {highlight.page_number}</p>
                      </Link>
                    ))
                )}
              </CardContent>
            </Card>
          </section>
        </div>
      </section>
    </div>
  );
}
