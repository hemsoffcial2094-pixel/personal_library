import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, BookOpen, CheckCircle2, Clock3, Flame, LibraryBig, Target } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/checkbox";
import { getAnalyticsData } from "@/server/analytics/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { formatDuration } from "@/lib/format";
import type { ActivityBucket } from "@/lib/analytics";

export const metadata: Metadata = {
  title: "Reading Statistics",
  description: "Your reading time, pages and streaks from real sessions.",
};

function BarChart({ buckets, emptyLabel }: { buckets: ActivityBucket[]; emptyLabel: string }) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.seconds));
  const hasData = buckets.some((bucket) => bucket.seconds > 0 || bucket.pages > 0);

  if (!hasData) {
    return <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <div className="grid gap-2">
      <div className="flex h-44 items-end gap-1.5 sm:gap-2.5" role="img" aria-label="Reading time bar chart">
        {buckets.map((bucket) => {
          const height = bucket.seconds > 0 ? Math.max(4, Math.round((bucket.seconds / max) * 100)) : 0;
          return (
            <div key={bucket.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
              <span className="text-[10px] tabular-nums text-muted-foreground">{bucket.seconds > 0 ? formatDuration(bucket.seconds) : ""}</span>
              <div
                className="w-full max-w-9 rounded-t-md bg-primary/80 transition-[height] duration-500"
                style={{ height: `${height}%` }}
                title={`${bucket.label}: ${formatDuration(bucket.seconds)}, ${bucket.pages} pages`}
              />
              <span className="w-full truncate text-center text-[10px] text-muted-foreground">{bucket.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default async function StatisticsPage() {
  const { supabase, user, profile } = await requireOnboardedUser();
  const { summary, totalBooks, completedBooks, goals } = await getAnalyticsData(supabase, user.id, profile);
  const totals = summary.totals;

  const pagesGoal = goals.find((goal) => goal.goal_type === "daily_pages");
  const weeklyMinutesGoal = goals.find((goal) => goal.goal_type === "weekly_minutes");
  const dailyGoalMinutes = profile.daily_goal_minutes;
  const todayMinutes = Math.floor(totals.todaySeconds / 60);
  const dailyPercent = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyGoalMinutes)) * 100));
  const pagesPercent = pagesGoal ? Math.min(100, Math.round((totals.todayPages / Math.max(1, pagesGoal.target_value)) * 100)) : null;
  const weekMinutes = Math.floor(totals.weekSeconds / 60);
  const weeklyPercent = weeklyMinutesGoal
    ? Math.min(100, Math.round((weekMinutes / Math.max(1, weeklyMinutesGoal.target_value)) * 100))
    : null;

  return (
    <div className="grid w-full gap-8">
      <PageHeader
        eyebrow="Your reading habits"
        title="Reading Statistics"
        description={`Calculated from your saved reading sessions in ${profile.timezone}. Nothing here is estimated or hardcoded.`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/settings">Adjust goals</Link>
          </Button>
        }
      />

      <section aria-label="Totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total reading time" value={formatDuration(totals.seconds)} hint={`${totals.sessions} ${totals.sessions === 1 ? "session" : "sessions"} across ${totals.activeDays} active ${totals.activeDays === 1 ? "day" : "days"}`} icon={Clock3} />
        <StatCard label="Pages read" value={totals.pages} hint={`About ${totals.activeDays > 0 ? Math.round(totals.pages / totals.activeDays) : 0} pages per active day`} icon={BookOpen} />
        <StatCard label="Current streak" value={totals.streak === 1 ? "1 day" : `${totals.streak} days`} hint="Today or yesterday keeps the streak alive" icon={Flame} />
        <StatCard label="Books finished" value={completedBooks} hint={`${totalBooks} books in your library`} icon={CheckCircle2} />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader className="pb-3">
            <p className="eyebrow mb-1">Today and this week</p>
            <CardTitle className="text-2xl">Goals</CardTitle>
            <CardDescription>Goals come from your profile and Settings.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Daily reading time</span>
                <span className="font-medium tabular-nums text-foreground">
                  {todayMinutes} / {dailyGoalMinutes} min
                </span>
              </div>
              <Progress value={dailyPercent} aria-label={`Daily reading time goal ${dailyPercent}% complete`} />
            </div>
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Daily pages</span>
                <span className="font-medium tabular-nums text-foreground">
                  {pagesGoal ? `${totals.todayPages} / ${pagesGoal.target_value} pages` : "No pages goal yet"}
                </span>
              </div>
              {pagesPercent !== null ? (
                <Progress value={pagesPercent} aria-label={`Daily pages goal ${pagesPercent}% complete`} />
              ) : (
                <p className="text-xs text-muted-foreground">
                  Set one in{" "}
                  <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
                    Settings
                  </Link>
                  .
                </p>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Weekly reading time</span>
                <span className="font-medium tabular-nums text-foreground">
                  {weeklyMinutesGoal ? `${weekMinutes} / ${weeklyMinutesGoal.target_value} min` : "No weekly goal yet"}
                </span>
              </div>
              {weeklyPercent !== null ? (
                <Progress value={weeklyPercent} aria-label={`Weekly reading time goal ${weeklyPercent}% complete`} />
              ) : (
                <p className="text-xs text-muted-foreground">
                  Set one in{" "}
                  <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
                    Settings
                  </Link>
                  .
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <p className="eyebrow mb-1">At a glance</p>
            <CardTitle className="text-2xl">Reading rhythm</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <BarChart3 className="size-4 text-primary" aria-hidden="true" />
                Average per active day
              </span>
              <span className="font-medium text-foreground">{formatDuration(totals.averageSecondsPerActiveDay)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Target className="size-4 text-primary" aria-hidden="true" />
                Last 7 days
              </span>
              <span className="font-medium text-foreground">{formatDuration(totals.weekSeconds)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <LibraryBig className="size-4 text-primary" aria-hidden="true" />
                Books in library
              </span>
              <span className="font-medium text-foreground">{totalBooks}</span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Time is counted only while the reader is open and you are active. Each session is saved when you turn the page, leave the
              reader or switch tabs.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl">Last 7 days</CardTitle>
            <CardDescription>Reading time per day. Labels show weekdays.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart buckets={summary.daily} emptyLabel="No reading recorded in the last 7 days." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl">Last 8 weeks</CardTitle>
            <CardDescription>Rolling 7-day windows ending today.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart buckets={summary.weekly} emptyLabel="No reading recorded in the last 8 weeks." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl">Last 6 months</CardTitle>
            <CardDescription>Calendar months, including this one.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart buckets={summary.monthly} emptyLabel="No reading recorded in the last 6 months." />
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-3">
        <p className="text-xs text-muted-foreground">
          Looking for individual sessions?{" "}
          <Link href="/history" className="font-medium text-primary underline-offset-4 hover:underline">
            Open reading history
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
