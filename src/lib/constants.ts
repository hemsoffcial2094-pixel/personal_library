export const APP_NAME = "LIBRARY";
export const APP_TAGLINE = "A private reading room for your books, notes and ideas.";

export const DEFAULT_DAILY_GOAL_MINUTES = 20;
export const DEFAULT_MAX_UPLOAD_MB = 45;
export const HARD_MAX_UPLOAD_MB = 50;
export const HARD_MAX_UPLOAD_BYTES = HARD_MAX_UPLOAD_MB * 1024 * 1024;
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 120;
export const BOOKS_PAGE_SIZE = 12;
export const HISTORY_PAGE_SIZE = 20;
export const SEARCH_RESULT_LIMIT = 8;
export const NOTES_PAGE_SIZE = 12;
export const MAX_COLLECTION_NAME = 80;

export const BOOK_COVER_COLOR_KEYS = ["umber", "bronze", "forest", "slate", "wine", "sand", "midnight"] as const;
export type BookCoverColor = (typeof BOOK_COVER_COLOR_KEYS)[number];

export const COVER_COLORS: Record<
  BookCoverColor,
  { label: string; base: string; spine: string; ink: string; accent: string }
> = {
  umber: { label: "Umber", base: "#3b2a1f", spine: "#291c14", ink: "#f1e3ce", accent: "#c99a5b" },
  bronze: { label: "Bronze", base: "#6b4a2a", spine: "#4b321b", ink: "#f8ecd9", accent: "#e3bd7f" },
  forest: { label: "Forest", base: "#243a30", spine: "#17271f", ink: "#e9efe3", accent: "#b9c89a" },
  slate: { label: "Slate", base: "#2c3842", spine: "#1d262e", ink: "#e8eef2", accent: "#a9c1d1" },
  wine: { label: "Wine", base: "#4a252b", spine: "#33181d", ink: "#f4e6e1", accent: "#d9a39a" },
  sand: { label: "Sand", base: "#d8c8ac", spine: "#b7a586", ink: "#33281c", accent: "#8a5a2b" },
  midnight: { label: "Midnight", base: "#20233f", spine: "#14162b", ink: "#e7e6f5", accent: "#b8b1e8" },
};

export const HIGHLIGHT_COLOR_KEYS = ["amber", "rose", "sage", "sky", "violet"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLOR_KEYS)[number];

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  { label: string; fill: string; underline: string; swatch: string }
> = {
  amber: { label: "Amber", fill: "rgba(219, 166, 63, 0.42)", underline: "#c48a24", swatch: "#d9a441" },
  rose: { label: "Rose", fill: "rgba(214, 116, 127, 0.36)", underline: "#c05668", swatch: "#d6747f" },
  sage: { label: "Sage", fill: "rgba(124, 161, 121, 0.4)", underline: "#5f8a60", swatch: "#7ca179" },
  sky: { label: "Sky", fill: "rgba(108, 158, 207, 0.38)", underline: "#4e83b8", swatch: "#6c9ecf" },
  violet: { label: "Violet", fill: "rgba(159, 131, 199, 0.38)", underline: "#8465b1", swatch: "#9f83c7" },
};

export const READING_THEMES = [
  { value: "paper", label: "Paper", description: "Warm ivory pages in daylight", swatch: "#e9e2d4" },
  { value: "sepia", label: "Sepia", description: "Soft amber for long evenings", swatch: "#cdb795" },
  { value: "ink", label: "Ink", description: "Deep charcoal for low light", swatch: "#11100e" },
] as const;

export const GENRE_SUGGESTIONS = [
  "Fiction",
  "Non-fiction",
  "Philosophy",
  "History",
  "Science",
  "Technology",
  "Biography",
  "Poetry",
  "Business",
  "Art & Design",
  "Research",
] as const;

export const BOOK_SORT_VALUES = ["recent", "added", "title", "author"] as const;
export type BookSort = (typeof BOOK_SORT_VALUES)[number];

export const BOOK_FILTER_VALUES = ["all", "reading", "completed", "unread", "favorites"] as const;
export type BookFilter = (typeof BOOK_FILTER_VALUES)[number];

export const BOOK_SORT_LABELS: Record<BookSort, string> = {
  recent: "Last opened",
  added: "Recently added",
  title: "Title A–Z",
  author: "Author A–Z",
};

export const BOOK_FILTER_LABELS: Record<BookFilter, string> = {
  all: "All books",
  reading: "Reading",
  completed: "Completed",
  unread: "Not started",
  favorites: "Favorites",
};

export const TIMEZONE_FALLBACKS = [
  "UTC",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "America/Toronto",
  "Asia/Dhaka",
  "Asia/Dubai",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Paris",
  "Pacific/Auckland",
] as const;
