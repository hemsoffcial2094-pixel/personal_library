import { addDaysToKey, dateKeyInTimeZone, formatMonthKey, formatShortDate, formatShortDay } from "@/lib/format";

export interface ActivitySessionInput {
  started_at: string;
  duration_seconds: number;
  pages_read: number;
}

export interface ActivityBucket {
  key: string;
  label: string;
  seconds: number;
  pages: number;
  sessions: number;
}

export interface ActivitySummary {
  todayKey: string;
  daily: ActivityBucket[];
  weekly: ActivityBucket[];
  monthly: ActivityBucket[];
  totals: {
    seconds: number;
    pages: number;
    sessions: number;
    activeDays: number;
    todaySeconds: number;
    todayPages: number;
    weekSeconds: number;
    streak: number;
    averageSecondsPerActiveDay: number;
  };
}

function emptyBucket(key: string, label: string): ActivityBucket {
  return { key, label, seconds: 0, pages: 0, sessions: 0 };
}

function monthKeyShift(year: number, monthIndex: number, delta: number): { year: number; month: number } {
  const total = year * 12 + monthIndex + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

/** Current streak in days, counting today or yesterday as the anchor. */
export function computeStreak(activeDayKeys: Iterable<string>, todayKey: string): number {
  const days = new Set(activeDayKeys);
  let cursor: string;
  if (days.has(todayKey)) {
    cursor = todayKey;
  } else {
    const yesterday = addDaysToKey(todayKey, -1);
    if (!days.has(yesterday)) return 0;
    cursor = yesterday;
  }
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  return streak;
}

export function buildActivitySummary(
  sessions: ActivitySessionInput[],
  timeZone: string,
  now: Date = new Date(),
): ActivitySummary {
  const todayKey = dateKeyInTimeZone(now, timeZone);
  const byDay = new Map<string, { seconds: number; pages: number; sessions: number }>();

  for (const session of sessions) {
    const seconds = Math.max(0, Number(session.duration_seconds) || 0);
    const pages = Math.max(0, Number(session.pages_read) || 0);
    if (seconds === 0 && pages === 0) continue;
    const key = dateKeyInTimeZone(session.started_at, timeZone);
    const current = byDay.get(key) ?? { seconds: 0, pages: 0, sessions: 0 };
    current.seconds += seconds;
    current.pages += pages;
    current.sessions += 1;
    byDay.set(key, current);
  }

  const dayCache = new Map<string, ActivityBucket>();
  const bucketForDay = (key: string, label: string): ActivityBucket => {
    const cached = dayCache.get(key);
    if (cached) return cached;
    const value = byDay.get(key);
    const bucket: ActivityBucket = value
      ? { key, label, seconds: value.seconds, pages: value.pages, sessions: value.sessions }
      : emptyBucket(key, label);
    dayCache.set(key, bucket);
    return bucket;
  };

  // Last 7 days, including today.
  const daily: ActivityBucket[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const key = addDaysToKey(todayKey, -offset);
    daily.push(bucketForDay(key, formatShortDay(key)));
  }

  // Last 8 rolling weeks (7-day windows ending today).
  const weekly: ActivityBucket[] = [];
  for (let week = 7; week >= 0; week -= 1) {
    const endKey = addDaysToKey(todayKey, -week * 7);
    const startKey = addDaysToKey(endKey, -6);
    const bucket = emptyBucket(startKey, formatShortDate(startKey));
    for (let i = 0; i < 7; i += 1) {
      const dayKey = addDaysToKey(startKey, i);
      const value = byDay.get(dayKey);
      if (value) {
        bucket.seconds += value.seconds;
        bucket.pages += value.pages;
        bucket.sessions += value.sessions;
      }
    }
    weekly.push(bucket);
  }

  // Last 6 calendar months, including the current month.
  const [todayYear, todayMonth] = todayKey.split("-").map((part) => Number.parseInt(part, 10));
  const monthly: ActivityBucket[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const { year, month } = monthKeyShift(todayYear, todayMonth - 1, -offset);
    const key = `${year}-${String(month + 1).padStart(2, "0")}`;
    const bucket = emptyBucket(key, formatMonthKey(key));
    for (const [dayKey, value] of byDay) {
      if (dayKey.startsWith(`${key}-`)) {
        bucket.seconds += value.seconds;
        bucket.pages += value.pages;
        bucket.sessions += value.sessions;
      }
    }
    monthly.push(bucket);
  }

  const activeDays = byDay.size;
  let totalSeconds = 0;
  let totalPages = 0;
  let totalSessions = 0;
  for (const value of byDay.values()) {
    totalSeconds += value.seconds;
    totalPages += value.pages;
    totalSessions += value.sessions;
  }

  const today = byDay.get(todayKey);
  const todaySeconds = today?.seconds ?? 0;
  const todayPages = today?.pages ?? 0;

  const weekKeys = new Set<string>();
  for (let i = 0; i < 7; i += 1) weekKeys.add(addDaysToKey(todayKey, -i));
  let weekSeconds = 0;
  for (const key of weekKeys) weekSeconds += byDay.get(key)?.seconds ?? 0;

  return {
    todayKey,
    daily,
    weekly,
    monthly,
    totals: {
      seconds: totalSeconds,
      pages: totalPages,
      sessions: totalSessions,
      activeDays,
      todaySeconds,
      todayPages,
      weekSeconds,
      streak: computeStreak(byDay.keys(), todayKey),
      averageSecondsPerActiveDay: activeDays > 0 ? Math.round(totalSeconds / activeDays) : 0,
    },
  };
}
