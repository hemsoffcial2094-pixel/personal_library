import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, BookOpen, Bookmark, CheckCircle2, Clock3, Flame, LibraryBig, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { BookTile } from "@/components/books/book-tile";
import { UploadDialog } from "@/components/books/upload-dialog";
import { QuickNoteDialog } from "@/components/notes/quick-note-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress as ProgressBar } from "@/components/ui/checkbox";
import { getCollections, getDashboardData, getDefaultNotebookId } from "@/server/books/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { getMaxUploadMb } from "@/server/config";
import { formatDuration, getHourInTimeZone, greetingForHour } from "@/lib/format";

export const metadata: Metadata = {
  title: "Home",
  description: "Your reading room at a glance.",
};

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireOnboardedUser();
  const [data, collections, notebookId] = await Promise.all([
    getDashboardData(supabase, user.id, profile),
    getCollections(supabase, user.id),
    getDefaultNotebookId(supabase, user.id),
  ]);

  const timeZone = profile.timezone;
  const greeting = greetingForHour(getHourInTimeZone(timeZone));
  const displayName = profile.display_name || user.email.split("@")[0] || "Reader";
  const collectionOptions = collections.map((collection) => ({ id: collection.id, name: collection.name }));
  const goalMinutes = data.profile.daily_goal_minutes;
  const todayMinutes = Math.floor(data.todaySeconds / 60);
  const goalPercent = Math.min(100, Math.round((todayMinutes / Math.max(1, goalMinutes)) * 100));
  const pagesGoalPercent = data.dailyPagesGoal
    ? Math.min(100, Math.round((data.todayPages / Math.max(1, data.dailyPagesGoal)) * 100))
    : null;
  const hasBooks = data.totalBooks > 0;

  return (
    <div className="grid w-full gap-8">
      <PageHeader
        eyebrow={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone })}
        title={`${greeting}, ${displayName}`}
        description="Continue where you stopped, or pick something new from your shelf."
        actions={
          <>
            <QuickNoteDialog
              notebookId={notebookId}
              trigger={
                <>
                  <Plus aria-hidden="true" />
                  Quick note
                </>
              }
              triggerVariant="outline"
              triggerSize="sm"
            />
            <UploadDialog
              collections={collectionOptions}
              maxUploadMb={getMaxUploadMb()}
              trigger={
                <>
                  <Plus aria-hidden="true" />
                  Upload PDF
                </>
              }
              triggerSize="sm"
            />
          </>
        }
      />

      <section aria-label="Reading overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Books in library" value={data.totalBooks} hint={`${data.completedBooks} completed`} icon={LibraryBig} />
        <StatCard label="Pages read" value={data.pagesRead} hint="All time, from saved sessions" icon={BookOpen} />
        <StatCard label="Current streak" value={data.streak === 1 ? "1 day" : `${data.streak} days`} hint={`${formatDuration(data.weeklySeconds)} read in the last 7 days`} icon={Flame} />
        <StatCard label="Read today" value={formatDuration(data.todaySeconds)} hint={`${data.todayPages} ${data.todayPages === 1 ? "page" : "pages"} today`} icon={Clock3} />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow mb-1">Today</p>
                <CardTitle className="text-2xl">Daily goal</CardTitle>
              </div>
              <BarChart3 className="size-5 text-primary/80" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="text-sm text-muted-foreground">Reading time</span>
                <span className="text-sm font-medium tabular-nums text-foreground">
                  {todayMinutes} / {goalMinutes} min
                </span>
              </div>
              <ProgressBar value={goalPercent} aria-label={`Daily reading goal ${goalPercent}% complete`} />
              <p className="mt-2 text-xs text-muted-foreground">
                {goalPercent >= 100
                  ? "Goal reached for today. Well done."
                  : `${Math.max(0, goalMinutes - todayMinutes)} minutes left to reach your goal.`}
              </p>
            </div>
            {pagesGoalPercent !== null && data.dailyPagesGoal ? (
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <span className="text-sm text-muted-foreground">Pages goal</span>
                  <span className="text-sm font-medium tabular-nums text-foreground">
                    {data.todayPages} / {data.dailyPagesGoal} pages
                  </span>
                </div>
                <ProgressBar value={pagesGoalPercent} aria-label={`Daily pages goal ${pagesGoalPercent}% complete`} />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Set a pages goal in{" "}
                <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
                  Settings
                </Link>
                .
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <p className="eyebrow mb-1">Library</p>
            <CardTitle className="text-2xl">Shelf summary</CardTitle>
            <CardDescription>How your collection is growing.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <BookOpen className="size-4 text-primary" aria-hidden="true" />
                Reading now
              </span>
              <span className="font-medium tabular-nums text-foreground">{data.currentlyReading.length}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                Completed
              </span>
              <span className="font-medium tabular-nums text-foreground">{data.completedBooks}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Bookmark className="size-4 text-primary" aria-hidden="true" />
                Favorites
              </span>
              <span className="font-medium tabular-nums text-foreground">{data.favorites.length}</span>
            </div>
            <Button asChild variant="outline" size="sm" className="mt-1 w-fit">
              <Link href="/statistics">
                Open reading statistics
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="continue-heading" className="grid gap-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow mb-1">Pick up where you left off</p>
            <h2 id="continue-heading" className="font-display text-3xl font-semibold leading-tight tracking-tight text-foreground">
              Continue reading
            </h2>
          </div>
          {data.currentlyReading.length > 0 ? (
            <Button asChild variant="ghost" size="sm">
              <Link href="/reading">
                View all
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </div>
        {data.currentlyReading.length > 0 ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {data.currentlyReading.map((book, index) => (
              <li key={book.id}>
                <BookTile book={book} timeZone={timeZone} priority={index < 4} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={BookOpen}
            title={hasBooks ? "Nothing in progress" : "Your library is waiting"}
            description={
              hasBooks
                ? "Open a book from your shelf and your progress will appear here."
                : "Upload your first PDF book. It stays private, and the reader remembers your place."
            }
            action={
              hasBooks ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/books">Browse my books</Link>
                </Button>
              ) : (
                <UploadDialog
                  collections={collectionOptions}
                  maxUploadMb={getMaxUploadMb()}
                  trigger="Upload your first PDF"
                  triggerSize="sm"
                />
              )
            }
          />
        )}
      </section>

      {data.recentlyOpened.length > 0 ? (
        <section aria-labelledby="opened-heading" className="grid gap-4">
          <div className="flex items-end justify-between gap-3">
            <h2 id="opened-heading" className="font-display text-3xl font-semibold leading-tight tracking-tight text-foreground">
              Recently opened
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/reading">
                Currently reading
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
            {data.recentlyOpened.slice(0, 6).map((book) => (
              <li key={book.id}>
                <BookTile book={book} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="added-heading" className="grid gap-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow mb-1">New on the shelf</p>
            <h2 id="added-heading" className="font-display text-3xl font-semibold leading-tight tracking-tight text-foreground">
              Recently added
            </h2>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/books?sort=added">
              View all
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        {data.recentlyAdded.length > 0 ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
            {data.recentlyAdded.slice(0, 6).map((book) => (
              <li key={book.id}>
                <BookTile book={book} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={LibraryBig}
            title="No books yet"
            description="Your uploaded PDFs will appear here, newest first."
            action={
              <UploadDialog collections={collectionOptions} maxUploadMb={getMaxUploadMb()} trigger="Upload a PDF" triggerSize="sm" />
            }
          />
        )}
      </section>

      {data.favorites.length > 0 ? (
        <section aria-labelledby="favorites-heading" className="grid gap-4">
          <div className="flex items-end justify-between gap-3">
            <h2 id="favorites-heading" className="font-display text-3xl font-semibold leading-tight tracking-tight text-foreground">
              Favorites
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/books?filter=favorites">
                View all
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
            {data.favorites.slice(0, 6).map((book) => (
              <li key={book.id}>
                <BookTile book={book} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
