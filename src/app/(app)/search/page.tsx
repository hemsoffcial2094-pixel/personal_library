import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark, FolderOpen, Highlighter, LibraryBig, NotebookPen, Search } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { BookTile } from "@/components/books/book-tile";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkdownPreview } from "@/components/shared/markdown-preview";
import { searchLibrary } from "@/server/analytics/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { truncate } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { consumeRateLimits } from "@/server/security/rate-limit";

export const metadata: Metadata = {
  title: "Search",
  description: "Search your books, collections, notes, highlights and bookmarks.",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user, profile } = await requireOnboardedUser();
  const query = (params.q ?? "").trim().slice(0, 100);
  const rate = await consumeRateLimits(supabase, [
    { action: "search", identifier: user.id, limit: 60, windowSeconds: 60 },
  ]);
  const results = query.length >= 2 && rate.allowed ? await searchLibrary(supabase, user.id, query) : null;

  const resultCount = results
    ? results.books.length + results.collections.length + results.notes.length + results.highlights.length + results.bookmarks.length
    : 0;

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Find anything"
        title="Search"
        description="Search across your books, collections, notes, highlights and bookmarks."
      />

      <form method="get" action="/search" role="search" className="flex max-w-2xl flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Search titles, authors, notes, quotes…"
            aria-label="Search your library"
            className="pl-9"
            autoFocus
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {!results ? (
        <EmptyState
          icon={Search}
          title={query.length === 1 ? "Keep typing" : "What are you looking for?"}
          description="Type at least two characters to search books, collections, notes, highlights and bookmarks."
        />
      ) : resultCount === 0 ? (
        <EmptyState
          icon={Search}
          title={`No results for “${results.query}”`}
          description="Try a shorter word, check the spelling, or search for an author or tag."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/search">New search</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-8">
          <p className="text-xs text-muted-foreground">
            {resultCount} {resultCount === 1 ? "result" : "results"} for “{results.query}”
          </p>

          {results.books.length > 0 ? (
            <section aria-labelledby="search-books">
              <h2 id="search-books" className="mb-4 flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
                <LibraryBig className="size-5 text-primary" aria-hidden="true" />
                Books <span className="text-base font-normal text-muted-foreground">({results.books.length})</span>
              </h2>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {results.books.map((book) => (
                  <li key={book.id}>
                    <BookTile book={book} timeZone={profile.timezone} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.collections.length > 0 ? (
            <section aria-labelledby="search-collections">
              <h2 id="search-collections" className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
                <FolderOpen className="size-5 text-primary" aria-hidden="true" />
                Collections <span className="text-base font-normal text-muted-foreground">({results.collections.length})</span>
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {results.collections.map((collection) => (
                  <li key={collection.id}>
                    <Link
                      href={`/collections/${collection.id}`}
                      className="block rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <p className="font-display text-xl font-semibold leading-tight text-foreground">{collection.name}</p>
                      {collection.description ? <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{collection.description}</p> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.notes.length > 0 ? (
            <section aria-labelledby="search-notes">
              <h2 id="search-notes" className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
                <NotebookPen className="size-5 text-primary" aria-hidden="true" />
                Notes <span className="text-base font-normal text-muted-foreground">({results.notes.length})</span>
              </h2>
              <ul className="grid gap-2">
                {results.notes.map((note) => (
                  <li key={note.id}>
                    <Link
                      href={`/notes?notebook=${note.notebook_id}&note=${note.id}`}
                      className="block rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <p className="font-display text-xl font-semibold leading-tight text-foreground">{note.title}</p>
                      <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                        <MarkdownPreview content={truncate(note.content, 240)} className="text-sm text-muted-foreground" />
                      </div>
                      {note.book_title ? <p className="mt-1.5 text-xs text-muted-foreground">{note.book_title}</p> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.highlights.length > 0 ? (
            <section aria-labelledby="search-highlights">
              <h2 id="search-highlights" className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
                <Highlighter className="size-5 text-primary" aria-hidden="true" />
                Highlights <span className="text-base font-normal text-muted-foreground">({results.highlights.length})</span>
              </h2>
              <ul className="grid gap-2">
                {results.highlights.map((highlight) => (
                  <li key={highlight.id}>
                    <Link
                      href={`/read/${highlight.book_id}?page=${highlight.page_number}`}
                      className="block rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <blockquote className="border-l-2 border-primary pl-3 font-display text-lg italic leading-snug text-foreground">
                        {truncate(highlight.selected_text, 240)}
                      </blockquote>
                      {highlight.note ? <p className="mt-2 text-sm text-muted-foreground">{truncate(highlight.note, 200)}</p> : null}
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {highlight.book_title}{highlight.book_author ? ` · ${highlight.book_author}` : ""} · Page {highlight.page_number}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.bookmarks.length > 0 ? (
            <section aria-labelledby="search-bookmarks">
              <h2 id="search-bookmarks" className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
                <Bookmark className="size-5 text-primary" aria-hidden="true" />
                Bookmarks <span className="text-base font-normal text-muted-foreground">({results.bookmarks.length})</span>
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {results.bookmarks.map((bookmark) => (
                  <li key={bookmark.id}>
                    <Link
                      href={`/read/${bookmark.book_id}?page=${bookmark.page_number}`}
                      className="block rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-xl font-semibold leading-tight text-foreground">{bookmark.label}</p>
                        <Badge variant="amber">Page {bookmark.page_number}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {bookmark.book_title} · {formatDate(bookmark.created_at, { timeZone: profile.timezone })}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
