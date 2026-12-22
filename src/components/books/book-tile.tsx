import Link from "next/link";
import { BookOpen, Bookmark } from "lucide-react";
import { BookCover } from "@/components/books/book-cover";
import { Progress } from "@/components/ui/checkbox";
import { formatPercent, formatRelativeDay } from "@/lib/format";
import type { BookWithProgress } from "@/types";
import { cn } from "@/lib/utils";

/** Presentational book card shared by the dashboard, bookshelf, reading list and search results. */
export function BookTile({
  book,
  timeZone = "UTC",
  priority = false,
  className,
  showFavorite = true,
}: {
  book: BookWithProgress;
  timeZone?: string;
  priority?: boolean;
  className?: string;
  showFavorite?: boolean;
}) {
  const percent = book.progress?.percent_complete ?? 0;
  const started = percent > 0 || Boolean(book.last_opened_at);
  const finished = book.status === "completed";

  return (
    <article className={cn("group relative flex flex-col", className)}>
      <Link
        href={`/books/${book.id}`}
        className="relative block rounded-r-md outline-none transition-transform duration-200 group-hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-ring/60"
        aria-label={`${book.title} by ${book.author || "Unknown author"}`}
      >
        <BookCover book={book} size="md" priority={priority} />
        {showFavorite && book.is_favorite ? (
          <span
            className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-black/55 text-primary backdrop-blur"
            title="Favorite"
          >
            <Bookmark className="size-3.5 fill-current" aria-hidden="true" />
            <span className="sr-only">Favorite</span>
          </span>
        ) : null}
      </Link>

      <div className="mt-3 flex flex-1 flex-col">
        <Link
          href={`/books/${book.id}`}
          className="line-clamp-2 font-display text-xl font-semibold leading-tight text-foreground outline-none hover:text-primary focus-visible:underline"
        >
          {book.title}
        </Link>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{book.author || "Unknown author"}</p>

        <div className="mt-3">
          {started ? (
            <>
              <Progress value={percent} aria-label={`Reading progress ${formatPercent(percent)}`} />
              <p className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{finished ? "Completed" : `${formatPercent(percent)} read`}</span>
                <span>{formatRelativeDay(book.progress?.last_read_at ?? book.last_opened_at, timeZone)}</span>
              </p>
            </>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {book.page_count} {book.page_count === 1 ? "page" : "pages"} · Not started
            </p>
          )}
        </div>

        <div className="mt-3">
          <Link
            href={`/read/${book.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <BookOpen className="size-3.5" aria-hidden="true" />
            {started && !finished ? "Continue" : finished ? "Read again" : "Read"}
          </Link>
        </div>
      </div>
    </article>
  );
}
