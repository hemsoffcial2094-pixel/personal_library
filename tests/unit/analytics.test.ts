import { describe, expect, it } from "vitest";
import { buildActivitySummary, computeStreak } from "@/lib/analytics";
import { addDaysToKey } from "@/lib/format";

describe("computeStreak", () => {
  it("counts consecutive days that end today", () => {
    const today = "2026-12-16";
    const days = [today, "2026-12-15", "2026-12-14"];
    expect(computeStreak(days, today)).toBe(3);
  });

  it("keeps a streak alive when the last active day was yesterday", () => {
    const today = "2026-12-16";
    expect(computeStreak(["2026-12-15", "2026-12-14"], today)).toBe(2);
  });

  it("returns zero when neither today nor yesterday is active", () => {
    expect(computeStreak(["2026-12-14"], "2026-12-16")).toBe(0);
  });

  it("returns zero for no activity", () => {
    expect(computeStreak([], "2026-12-16")).toBe(0);
  });
});

describe("buildActivitySummary", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");

  it("groups sessions by day in the chosen timezone and fills empty buckets", () => {
    const summary = buildActivitySummary(
      [
        { started_at: "2026-12-16T08:00:00.000Z", duration_seconds: 600, pages_read: 12 },
        { started_at: "2026-12-15T23:30:00.000Z", duration_seconds: 300, pages_read: 5 },
        { started_at: "2026-12-10T10:00:00.000Z", duration_seconds: 120, pages_read: 0 },
      ],
      "UTC",
      now,
    );

    expect(summary.daily).toHaveLength(7);
    expect(summary.weekly).toHaveLength(8);
    expect(summary.monthly).toHaveLength(6);
    expect(summary.todayKey).toBe("2026-12-16");
    expect(summary.totals.todaySeconds).toBe(600);
    expect(summary.totals.todayPages).toBe(12);
    expect(summary.totals.seconds).toBe(1020);
    expect(summary.totals.pages).toBe(17);
    expect(summary.totals.sessions).toBe(3);
    expect(summary.totals.activeDays).toBe(3);
    expect(summary.totals.streak).toBe(2);
    expect(summary.totals.weekSeconds).toBe(1020);
    expect(summary.totals.averageSecondsPerActiveDay).toBe(340);

    const day = summary.daily.find((bucket) => bucket.key === "2026-12-16");
    expect(day?.seconds).toBe(600);
    const previous = summary.daily.find((bucket) => bucket.key === "2026-12-15");
    expect(previous?.seconds).toBe(300);
    const empty = summary.daily.find((bucket) => bucket.key === "2026-12-12");
    expect(empty?.seconds).toBe(0);
  });

  it("ignores empty sessions and handles an empty history", () => {
    const summary = buildActivitySummary(
      [{ started_at: "2026-12-16T08:00:00.000Z", duration_seconds: 0, pages_read: 0 }],
      "UTC",
      now,
    );
    expect(summary.totals.seconds).toBe(0);
    expect(summary.totals.sessions).toBe(0);
    expect(summary.totals.streak).toBe(0);
    expect(summary.daily.every((bucket) => bucket.seconds === 0)).toBe(true);
  });

  it("uses the timezone to decide which day a session belongs to", () => {
    // 22:30 UTC on Dec 15 is already 07:30 on Dec 16 in Tokyo (UTC+9).
    const lateUtc = "2026-12-15T22:30:00.000Z";
    const utc = buildActivitySummary([{ started_at: lateUtc, duration_seconds: 60, pages_read: 1 }], "UTC", now);
    const tokyo = buildActivitySummary([{ started_at: lateUtc, duration_seconds: 60, pages_read: 1 }], "Asia/Tokyo", now);

    expect(utc.totals.todaySeconds).toBe(0);
    expect(tokyo.totals.todaySeconds).toBe(60);
    expect(tokyo.daily.find((bucket) => bucket.key === addDaysToKey(tokyo.todayKey, -1))?.seconds).toBe(0);
    expect(tokyo.totals.seconds).toBe(60);
  });

  it("builds rolling weekly and monthly totals from the same sessions", () => {
    const summary = buildActivitySummary(
      [
        { started_at: "2026-12-16T08:00:00.000Z", duration_seconds: 100, pages_read: 2 },
        { started_at: "2026-12-01T08:00:00.000Z", duration_seconds: 200, pages_read: 3 },
        { started_at: "2026-07-01T08:00:00.000Z", duration_seconds: 400, pages_read: 4 },
      ],
      "UTC",
      now,
    );

    const december = summary.monthly.find((bucket) => bucket.key === "2026-12");
    expect(december?.seconds).toBe(300);
    const july = summary.monthly.find((bucket) => bucket.key === "2026-07");
    expect(july?.seconds).toBe(400);
    expect(summary.monthly.find((bucket) => bucket.key === "2026-06")).toBeUndefined();
    const totalWeekly = summary.weekly.reduce((sum, bucket) => sum + bucket.seconds, 0);
    expect(totalWeekly).toBe(300);
  });
});
