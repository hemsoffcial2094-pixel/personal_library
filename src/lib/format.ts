export function dateKeyInTimeZone(input: Date | string, timeZone: string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return "UTC";
  }
}

export function getHourInTimeZone(timeZone: string, date = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    hour: "numeric",
    hour12: false,
  }).format(date);
  return Number.parseInt(hour, 10) % 24;
}

export function greetingForHour(hour: number): string {
  if (hour < 5) return "Still reading";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "A quiet night for reading";
}

export function formatDate(
  input: Date | string | null | undefined,
  options: { timeZone?: string; withTime?: boolean; long?: boolean } = {},
): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  const timeZone = safeTimeZone(options.timeZone);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: options.long ? "long" : "short",
    day: "numeric",
    year: "numeric",
    ...(options.withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
  return formatter.format(date);
}

export function formatRelativeDay(input: Date | string | null | undefined, timeZone = "UTC"): string {
  if (!input) return "Never";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "Never";
  const todayKey = dateKeyInTimeZone(new Date(), timeZone);
  const key = dateKeyInTimeZone(date, timeZone);
  if (key === todayKey) return "Today";
  const today = keyToUtcDate(todayKey);
  const target = keyToUtcDate(key);
  const diff = Math.round((today.getTime() - target.getTime()) / 86_400_000);
  if (diff === 1) return "Yesterday";
  if (diff > 1 && diff < 7) return `${diff} days ago`;
  return formatDate(date, { timeZone });
}

export function keyToUtcDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDaysToKey(key: string, delta: number): string {
  const date = keyToUtcDate(key);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds === 0) return "0m";
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes === 0) return "<1m";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${totalMinutes}m`;
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(Math.min(100, Math.max(0, safe)));
  return `${rounded}%`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map((part) => Number.parseInt(part, 10));
  return new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, (month || 1) - 1, 1)),
  );
}

export function formatShortDay(key: string): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(keyToUtcDate(key));
}

export function formatShortDate(key: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    keyToUtcDate(key),
  );
}
