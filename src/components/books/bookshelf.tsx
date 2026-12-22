"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bookmark,
  BookmarkX,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderMinus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { BookCover } from "@/components/books/book-cover";
import {
  BOOK_SORT_LABELS,
  BOOK_SORT_VALUES,
  COVER_COLORS,
  type BookCoverColor,
  type BookFilter,
  type BookSort,
} from "@/lib/constants";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bulkDeleteBooksAction, bulkSetFavoriteAction, deleteBookAction, setFavoriteAction } from "@/server/actions/books";
import { removeBooksFromCollectionAction } from "@/server/actions/collections";
import type { BookWithProgress } from "@/types";

interface BookshelfProps {
  books: BookWithProgress[];
  total: number;
  page: number;
  pageCount: number;
  q: string;
  sort: BookSort;
  filter: BookFilter;
  collectionId?: string;
  timeZone?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

interface ShelfTab {
  key: string;
  label: string;
  filter: BookFilter;
  sort?: BookSort;
  href?: string;
}

const SHELF_TABS: ShelfTab[] = [
  { key: "all", label: "All", filter: "all" },
  { key: "reading", label: "Reading", filter: "reading" },
  { key: "unread", label: "To read", filter: "unread" },
  { key: "completed", label: "Completed", filter: "completed" },
  { key: "added", label: "Recently added", filter: "all", sort: "added" },
  { key: "collections", label: "Collections", filter: "all", href: "/collections" },
];

const SPINE_DROPS = [0, -14, -6, -20, -2, -12];

function buildQuery(base: Record<string, string | undefined>, overrides: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  const merged = { ...base, ...overrides };
  for (const [key, value] of Object.entries(merged)) {
    if (value && value !== "all" && value !== "recent" && value !== "1") params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

function statusLabel(book: BookWithProgress): string {
  if (book.status === "completed") return "Completed";
  if (book.status === "reading") return "Reading";
  return "To read";
}

export function Bookshelf({
  books,
  total,
  page,
  pageCount,
  q,
  sort,
  filter,
  collectionId,
  emptyTitle = "No books here yet",
  emptyDescription = "Upload a PDF to start building your library.",
}: BookshelfProps) {
  const router = useRouter();
  const pathname = usePathname();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState(q);
  const [selectedId, setSelectedId] = useState<string | null>(books[0]?.id ?? null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ ids: string[]; title: string; single: boolean } | null>(null);

  // Fall back to the first visible book when a filter changes the list.
  const activeSelectedId = books.some((book) => book.id === selectedId) ? selectedId : (books[0]?.id ?? null);
  const activeId = (hoveredId && books.some((book) => book.id === hoveredId) ? hoveredId : null) ?? activeSelectedId;
  const activeIndex = books.findIndex((book) => book.id === activeId);
  const shownBook = books.find((book) => book.id === activeId) ?? books[0] ?? null;
  const isPreviewing = Boolean(hoveredId && hoveredId === activeId && activeId !== activeSelectedId);

  const baseParams = useMemo(
    () => ({
      q: q || undefined,
      sort: sort !== "recent" ? sort : undefined,
      filter: filter !== "all" ? filter : undefined,
      page: page > 1 ? String(page) : undefined,
    }),
    [q, sort, filter, page],
  );

  function navigate(overrides: Record<string, string | undefined>) {
    router.push(`${pathname}${buildQuery(baseParams, overrides)}`);
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ q: query.replace(/\s+/g, " ").trim() || undefined, page: undefined });
  }

  function isTabActive(tab: ShelfTab): boolean {
    if (tab.href) return pathname === tab.href || pathname.startsWith(`${tab.href}/`);
    if (tab.key === "added") return filter === "all" && sort === "added";
    if (tab.key === "all") return filter === "all" && sort !== "added";
    return filter === tab.filter;
  }

  function openTab(tab: ShelfTab) {
    if (tab.href) {
      router.push(tab.href);
      return;
    }
    const nextSort = tab.sort ?? (sort === "added" ? "recent" : sort);
    navigate({ filter: tab.filter, sort: nextSort, page: undefined });
  }

  function focusBook(bookId: string) {
    requestAnimationFrame(() => {
      const node = scrollerRef.current?.querySelector<HTMLElement>(`[data-book-id="${bookId}"]`);
      node?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    });
  }

  function handleBookClick(book: BookWithProgress) {
    if (selecting) {
      toggleSelected(book.id);
      return;
    }
    setSelectedId(book.id);
    focusBook(book.id);
  }

  const selectedIds = useMemo(() => books.filter((book) => selected.has(book.id)).map((book) => book.id), [books, selected]);

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runBulkFavorite(isFavorite: boolean) {
    if (selectedIds.length === 0 || pending) return;
    setPending(true);
    try {
      const result = await bulkSetFavoriteAction({ bookIds: selectedIds, isFavorite });
      if (!result.ok) {
        toast.error("Could not update the selected books", { description: result.error });
        return;
      }
      toast.success(isFavorite ? "Added to favorites." : "Removed from favorites.");
      setSelected(new Set());
      router.refresh();
    } catch {
      toast.error("Could not update the selected books", { description: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  async function toggleFavorite(book: BookWithProgress) {
    const result = await setFavoriteAction({ bookId: book.id, isFavorite: !book.is_favorite });
    if (!result.ok) {
      toast.error("Could not update favorites", { description: result.error });
      return;
    }
    router.refresh();
  }

  async function confirmDeleteSelected() {
    if (!confirmDelete) return;
    setPending(true);
    try {
      if (confirmDelete.single) {
        const result = await deleteBookAction({ bookId: confirmDelete.ids[0] });
        if (!result.ok) {
          toast.error("Could not delete this book", { description: result.error });
          return;
        }
        toast.success("Book deleted.");
      } else if (collectionId) {
        const result = await removeBooksFromCollectionAction({ collectionId, bookIds: confirmDelete.ids });
        if (!result.ok) {
          toast.error("Could not remove the selected books", { description: result.error });
          return;
        }
        toast.success("Books removed from this collection.");
      } else {
        const result = await bulkDeleteBooksAction({ bookIds: confirmDelete.ids });
        if (!result.ok) {
          toast.error("Could not delete the selected books", { description: result.error });
          return;
        }
        toast.success(`${result.data?.deleted ?? confirmDelete.ids.length} books deleted.`);
      }
      setSelected(new Set());
      setConfirmDelete(null);
      router.refresh();
    } catch {
      toast.error("The action did not finish", { description: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="film-shelf">
      {/* Toolbar: collection filters, search and sort */}
      <div className="film-toolbar">
        <nav aria-label="Collection filters" className="film-tabs no-scrollbar">
          {SHELF_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => openTab(tab)}
              aria-current={isTabActive(tab) ? "page" : undefined}
              className={cn("film-tab", isTabActive(tab) && "is-active")}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="film-toolbar-right">
          <form onSubmit={handleSearch} role="search" className="film-search-wrap">
            <Search className="film-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search the archive"
              aria-label="Search books"
              className="film-search"
            />
          </form>

          <label className="film-sort-wrap">
            <span className="sr-only">Sort books</span>
            <select
              value={sort}
              onChange={(event) => navigate({ sort: event.target.value as BookSort, page: undefined })}
              aria-label="Sort books"
              className="film-select"
            >
              {BOOK_SORT_VALUES.map((value) => (
                <option key={value} value={value}>
                  {BOOK_SORT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setSelecting((value) => !value);
              setSelected(new Set());
            }}
            aria-pressed={selecting}
            className={cn("film-tool-button", selecting && "is-active")}
          >
            {selecting ? "Done" : "Select"}
          </button>
          <span className="film-count">
            {total} {total === 1 ? "volume" : "volumes"}
          </span>
        </div>
      </div>

      {selecting && books.length > 0 ? (
        <div className="film-bulk">
          <span className="film-bulk-count">{selectedIds.length > 0 ? `${selectedIds.length} selected` : "Tap books to select them"}</span>
          {selectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {!collectionId ? (
                <>
                  <button type="button" className="film-tool-button" disabled={pending} onClick={() => void runBulkFavorite(true)}>
                    <Star aria-hidden="true" />
                    Favorite
                  </button>
                  <button type="button" className="film-tool-button" disabled={pending} onClick={() => void runBulkFavorite(false)}>
                    <BookmarkX aria-hidden="true" />
                    Unfavorite
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="film-tool-button is-danger"
                disabled={pending}
                onClick={() =>
                  setConfirmDelete({
                    ids: selectedIds,
                    title: collectionId
                      ? `Remove ${selectedIds.length} ${selectedIds.length === 1 ? "book" : "books"} from this collection?`
                      : `Delete ${selectedIds.length} ${selectedIds.length === 1 ? "book" : "books"}?`,
                    single: false,
                  })
                }
              >
                {collectionId ? <FolderMinus aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
                {collectionId ? "Remove" : "Delete"}
              </button>
              <button type="button" className="film-tool-button" onClick={() => setSelected(new Set())}>
                <X aria-hidden="true" />
                Clear
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {books.length === 0 || !shownBook ? (
        <div className="film-empty">
          <p className="film-eyebrow">The archive is empty</p>
          <h3 className="mt-3 font-display text-3xl font-medium leading-tight text-[#F3F0EB]">{emptyTitle}</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#929292]">{emptyDescription}</p>
          {q || filter !== "all" ? (
            <button type="button" className="film-tool-button mt-6" onClick={() => router.push(pathname)}>
              Clear search and filters
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* 3D exhibition */}
          <div className="film-stage">
            <div ref={scrollerRef} className="film-scroller no-scrollbar">
              <ul className="film-row" onMouseLeave={() => setHoveredId(null)}>
                {books.map((book, index) => {
                  const palette = COVER_COLORS[(book.cover_color as BookCoverColor) ?? "umber"] ?? COVER_COLORS.umber;
                  const isActive = book.id === activeId;
                  const isHovered = book.id === hoveredId && isActive && !selecting;
                  const distance = activeIndex >= 0 ? Math.max(-3, Math.min(3, index - activeIndex)) : 0;
                  const isChecked = selected.has(book.id);
                  return (
                    <li
                      key={book.id}
                      data-book-id={book.id}
                      className={cn(
                        "film-book",
                        isActive && "is-active",
                        isHovered && "is-hovered",
                        isChecked && "is-checked",
                      )}
                    >
                      <button
                        type="button"
                        className="film-book-hit"
                        onClick={() => handleBookClick(book)}
                        onMouseEnter={() => {
                          if (!selecting) setHoveredId(book.id);
                        }}
                        onMouseLeave={() => setHoveredId((current) => (current === book.id ? null : current))}
                        onFocus={() => {
                          if (!selecting) setHoveredId(book.id);
                        }}
                        onBlur={() => setHoveredId((current) => (current === book.id ? null : current))}
                        aria-label={`${book.title} by ${book.author || "Unknown author"}`}
                        aria-pressed={selecting ? isChecked : book.id === activeSelectedId}
                      >
                        <span
                          className="film-book-spine"
                          aria-hidden="true"
                          style={{
                            backgroundColor: palette.base,
                            color: palette.ink,
                            ["--spine-rot" as string]: `${distance * 5}deg`,
                            ["--spine-drop" as string]: `${SPINE_DROPS[index % SPINE_DROPS.length]}px`,
                          }}
                        >
                          <span className="film-spine-band" style={{ backgroundColor: palette.accent }} />
                          <span className="film-spine-title font-display">{book.title}</span>
                          <span className="film-spine-author">{book.author || "Unknown author"}</span>
                          <span className="film-spine-band" style={{ backgroundColor: palette.accent }} />
                        </span>

                        <span className="film-book-cover" aria-hidden="true">
                          <span className="film-book-face">
                            <BookCover book={book} size="lg" priority={index < 3} className="film-cover-inner" />
                          </span>
                          <span className="film-book-pages" />
                        </span>

                        {selecting ? (
                          <span className={cn("film-book-check", isChecked && "is-checked")} aria-hidden="true">
                            {isChecked ? <Check className="size-3" /> : null}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Museum caption */}
          <div className="film-caption" aria-live="polite">
            <div className="film-caption-rule" aria-hidden="true" />
            <p className="film-eyebrow">{isPreviewing ? "Preview" : shownBook.status === "reading" ? "Now reading" : "Now exhibiting"}</p>
            <h2 className="film-caption-title font-display">{shownBook.title}</h2>
            <p className="film-caption-author">{shownBook.author || "Unknown author"}</p>

            <div className="film-meta">
              {shownBook.published_year ? <span>{shownBook.published_year}</span> : null}
              {shownBook.genre ? <span className="film-meta-strong">{shownBook.genre}</span> : null}
              <span>{statusLabel(shownBook)}</span>
              <span>{formatPercent(shownBook.progress?.percent_complete ?? 0)} read</span>
              {shownBook.progress && shownBook.progress.current_page > 0 && (shownBook.progress.total_pages || shownBook.page_count) > 0 ? (
                <span>
                  Page {shownBook.progress.current_page} of {shownBook.progress.total_pages || shownBook.page_count}
                </span>
              ) : (
                <span>
                  {shownBook.page_count} {shownBook.page_count === 1 ? "page" : "pages"}
                </span>
              )}
            </div>

            <div
              className="film-progress"
              role="progressbar"
              aria-label={`Reading progress ${formatPercent(shownBook.progress?.percent_complete ?? 0)}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.min(100, Math.max(0, shownBook.progress?.percent_complete ?? 0)))}
            >
              <span style={{ width: `${Math.min(100, Math.max(0, shownBook.progress?.percent_complete ?? 0))}%` }} />
            </div>

            <div className="film-actions">
              <Link href={`/read/${shownBook.id}`} className="film-open">
                <BookOpen aria-hidden="true" className="size-3.5" />
                {(shownBook.progress?.percent_complete ?? 0) > 0 && shownBook.status !== "completed" ? "Continue reading" : "Open book"}
              </Link>
              <Link href={`/books/${shownBook.id}`} className="film-ghost">
                Details
              </Link>
              <button
                type="button"
                className="film-icon-button"
                onClick={() => void toggleFavorite(shownBook)}
                aria-label={shownBook.is_favorite ? `Remove ${shownBook.title} from favorites` : `Add ${shownBook.title} to favorites`}
                aria-pressed={shownBook.is_favorite}
                title={shownBook.is_favorite ? "Remove from favorites" : "Add to favorites"}
              >
                <Bookmark className={cn("size-4", shownBook.is_favorite && "fill-current text-[#A62C2C]")} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="film-icon-button"
                onClick={() => setConfirmDelete({ ids: [shownBook.id], title: `Delete “${shownBook.title}”?`, single: true })}
                aria-label={`Delete ${shownBook.title}`}
                title="Delete book"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Touch navigation */}
          {books.length > 1 ? (
            <div className="film-filmstrip-nav">
              <button
                type="button"
                className="film-icon-button"
                aria-label="Previous book"
                onClick={() => {
                  const prev = books[Math.max(0, activeIndex - 1)];
                  if (prev) {
                    setSelectedId(prev.id);
                    focusBook(prev.id);
                  }
                }}
                disabled={activeIndex <= 0}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <span className="film-heavy">
                {`${String(Math.max(1, activeIndex + 1)).padStart(2, "0")} / ${String(books.length).padStart(2, "0")}`}
              </span>
              <button
                type="button"
                className="film-icon-button"
                aria-label="Next book"
                onClick={() => {
                  const next = books[Math.min(books.length - 1, activeIndex + 1)];
                  if (next) {
                    setSelectedId(next.id);
                    focusBook(next.id);
                  }
                }}
                disabled={activeIndex >= books.length - 1}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </>
      )}

      {pageCount > 1 ? (
        <nav aria-label="Bookshelf pages" className="film-pagination">
          <button type="button" className="film-tool-button" disabled={page <= 1} onClick={() => navigate({ page: String(page - 1) })}>
            <ChevronLeft aria-hidden="true" />
            Previous
          </button>
          <p className="film-heavy">
            Page {page} of {pageCount}
          </p>
          <button type="button" className="film-tool-button" disabled={page >= pageCount} onClick={() => navigate({ page: String(page + 1) })}>
            Next
            <ChevronRight aria-hidden="true" />
          </button>
        </nav>
      ) : null}

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(open) => (!open && !pending ? setConfirmDelete(null) : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDelete?.title ?? "Are you sure?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {collectionId
                ? "The books stay in your library. They are only removed from this collection."
                : "This permanently deletes the book, its PDF, its reading progress, bookmarks, highlights and notes attached to it. This cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void confirmDeleteSelected()} disabled={pending} loading={pending}>
              {collectionId ? "Remove" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
