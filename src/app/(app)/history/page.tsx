import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, History as HistoryIcon } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { getSessionsPage } from "@/server/notebooks/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { formatDate, formatDuration } from "@/lib/format";

export const metadata: Metadata = {
  title: "Reading History",
  description: "Every reading session in your library.",
};

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user, profile } = await requireOnboardedUser();
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const { sessions, total, page, pageCount } = await getSessionsPage(supabase, user.id, requestedPage);

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Reading log"
        title="Reading History"
        description="Each entry is a real reading session recorded by the reader. Times are shown in your timezone."
      />

      {total === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title="No reading sessions yet"
          description="Open a book and read for a moment. Your sessions appear here with time, pages and duration."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/books">Browse my books</Link>
            </Button>
          }
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {total} {total === 1 ? "session" : "sessions"} recorded
          </p>
          <ol className="grid gap-2">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/books/${session.book_id}`}
                    className="block truncate font-display text-xl font-semibold leading-tight text-foreground outline-none hover:text-primary focus-visible:underline"
                  >
                    {session.book_title}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {session.book_author ? `${session.book_author} · ` : ""}
                    {formatDate(session.started_at, { timeZone: profile.timezone, withTime: true })}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Badge variant="amber">{formatDuration(session.duration_seconds)}</Badge>
                  <Badge variant="outline">
                    {session.pages_read} {session.pages_read === 1 ? "page" : "pages"}
                  </Badge>
                  {session.start_page ? (
                    <Badge variant="outline">
                      p. {session.start_page}
                      {session.end_page && session.end_page !== session.start_page ? `–${session.end_page}` : ""}
                    </Badge>
                  ) : null}
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/read/${session.book_id}${session.end_page ? `?page=${session.end_page}` : ""}`}>Open book</Link>
                  </Button>
                </div>
              </li>
            ))}
          </ol>

          {pageCount > 1 ? (
            <nav aria-label="History pages" className="flex items-center justify-between gap-3">
              {page > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/history?page=${page - 1}`}>
                    <ChevronLeft aria-hidden="true" />
                    Previous
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  <ChevronLeft aria-hidden="true" />
                  Previous
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                Page {page} of {pageCount}
              </p>
              {page < pageCount ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/history?page=${page + 1}`}>
                    Next
                    <ChevronRight aria-hidden="true" />
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Next
                  <ChevronRight aria-hidden="true" />
                </Button>
              )}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
