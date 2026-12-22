"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ExternalLink, Highlighter, NotebookPen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { HIGHLIGHT_COLORS, type HighlightColor } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { deleteBookmarkAction } from "@/server/actions/reader";
import { deleteHighlightAction } from "@/server/actions/reader";
import { saveHighlightAsNoteAction } from "@/server/actions/notes";
import type { BookmarkWithBook, HighlightWithBook } from "@/types";

function swatch(color: string): string {
  return HIGHLIGHT_COLORS[(color as HighlightColor) ?? "amber"]?.swatch ?? HIGHLIGHT_COLORS.amber.swatch;
}

export function BookmarksList({ bookmarks, timeZone }: { bookmarks: BookmarkWithBook[]; timeZone: string }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    setPendingId(id);
    try {
      const result = await deleteBookmarkAction({ id });
      if (!result.ok) {
        toast.error("Could not remove this bookmark", { description: result.error });
        return;
      }
      toast.success("Bookmark removed.");
      router.refresh();
    } catch {
      toast.error("Could not remove this bookmark", { description: "Check your connection and try again." });
    } finally {
      setPendingId(null);
    }
  }

  if (bookmarks.length === 0) {
    return (
      <EmptyState
        icon={Bookmark}
        title="No bookmarks yet"
        description="Open a book in the reader and press B or use the bookmark button to mark a page. Your bookmarks appear here."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/books">Browse my books</Link>
          </Button>
        }
      />
    );
  }

  return (
    <ul className="grid gap-3">
      {bookmarks.map((bookmark) => (
        <li key={bookmark.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-start">
          <span
            className="mt-1 hidden size-9 shrink-0 place-items-center rounded-full sm:grid"
            style={{ backgroundColor: `${swatch(bookmark.color)}33`, color: swatch(bookmark.color) }}
            aria-hidden="true"
          >
            <Bookmark className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-xl font-semibold leading-tight text-foreground">{bookmark.label}</h3>
              <Badge variant="amber">Page {bookmark.page_number}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {bookmark.book_title}
              {bookmark.book_author ? ` · ${bookmark.book_author}` : ""}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Saved {formatDate(bookmark.created_at, { timeZone, withTime: true })}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/read/${bookmark.book_id}?page=${bookmark.page_number}`}>
                <ExternalLink aria-hidden="true" />
                Open page
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void handleDelete(bookmark.id)} loading={pendingId === bookmark.id}>
              <Trash2 aria-hidden="true" />
              Remove
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function HighlightsList({
  highlights,
  defaultNotebookId,
  timeZone,
}: {
  highlights: HighlightWithBook[];
  defaultNotebookId: string;
  timeZone: string;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    setPendingId(id);
    try {
      const result = await deleteHighlightAction({ id });
      if (!result.ok) {
        toast.error("Could not remove this highlight", { description: result.error });
        return;
      }
      toast.success("Highlight removed.");
      router.refresh();
    } catch {
      toast.error("Could not remove this highlight", { description: "Check your connection and try again." });
    } finally {
      setPendingId(null);
    }
  }

  async function handleSaveAsNote(highlight: HighlightWithBook) {
    setPendingId(highlight.id);
    try {
      const result = await saveHighlightAsNoteAction({ highlightId: highlight.id, notebookId: defaultNotebookId });
      if (!result.ok || !result.data) {
        toast.error("Could not save this highlight as a note", { description: result.error });
        return;
      }
      toast.success(result.data.existing ? "This highlight is already in your notebook." : "Saved to your Research Notebook.");
      if (result.data.noteId) router.push(`/notes?notebook=${defaultNotebookId}&note=${result.data.noteId}`);
    } catch {
      toast.error("Could not save this highlight as a note", { description: "Check your connection and try again." });
    } finally {
      setPendingId(null);
    }
  }

  if (highlights.length === 0) {
    return (
      <EmptyState
        icon={Highlighter}
        title="No highlights yet"
        description="Select text in the reader to highlight or underline it. Add a color, tags and a note, and it will appear here."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/books">Browse my books</Link>
          </Button>
        }
      />
    );
  }

  return (
    <ul className="grid gap-3">
      {highlights.map((highlight) => (
        <li key={highlight.id} className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <span
              aria-hidden="true"
              className="mt-1 hidden h-full w-1 shrink-0 self-stretch rounded-full sm:block"
              style={{ backgroundColor: swatch(highlight.color) }}
            />
            <div className="min-w-0 flex-1">
              <blockquote
                className="border-l-2 pl-3 font-display text-lg italic leading-snug text-foreground"
                style={{ borderColor: swatch(highlight.color) }}
              >
                {highlight.selected_text}
              </blockquote>
              {highlight.note ? (
                <p className="mt-2 whitespace-pre-line rounded-lg bg-muted/60 px-3 py-2 text-sm leading-relaxed text-foreground">
                  {highlight.note}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>{highlight.book_title}{highlight.book_author ? ` · ${highlight.book_author}` : ""}</span>
                <span>Page {highlight.page_number}</span>
                <span>{highlight.kind === "underline" ? "Underline" : "Highlight"}</span>
                <span>{formatDate(highlight.created_at, { timeZone })}</span>
                {highlight.tags.length > 0 ? (
                  <span className="flex flex-wrap gap-1">
                    {highlight.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">#{tag}</span>
                    ))}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/read/${highlight.book_id}?page=${highlight.page_number}`}>
                  <ExternalLink aria-hidden="true" />
                  Open page
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void handleSaveAsNote(highlight)} loading={pendingId === highlight.id}>
                <NotebookPen aria-hidden="true" />
                Save as note
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void handleDelete(highlight.id)} disabled={pendingId === highlight.id}>
                <Trash2 aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
