import type {
  BookCoverColor,
  BookFilter,
  BookSort,
  HighlightColor,
} from "@/lib/constants";

export type ReadingTheme = "paper" | "sepia" | "ink";
export type BookStatus = "unread" | "reading" | "completed";
export type HighlightKind = "highlight" | "underline";
export type NotebookKind = "general" | "book";
export type NoteKind = "note" | "quotation" | "highlight";
export type GoalType = "daily_minutes" | "daily_pages" | "weekly_minutes";

export interface Profile {
  id: string;
  display_name: string;
  onboarding_completed: boolean;
  daily_goal_minutes: number;
  reading_theme: ReadingTheme;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface ReadingProgress {
  book_id: string;
  user_id: string;
  current_page: number;
  total_pages: number;
  percent_complete: number;
  scroll_position: number;
  last_read_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Book {
  id: string;
  user_id: string;
  title: string;
  author: string;
  description: string;
  storage_path: string;
  cover_path: string | null;
  cover_color: BookCoverColor;
  genre: string;
  published_year: number | null;
  page_count: number;
  file_size: number;
  is_favorite: boolean;
  status: BookStatus;
  last_opened_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookWithProgress extends Book {
  progress: ReadingProgress | null;
  cover_url: string | null;
  collection_ids?: string[];
}

export interface Collection {
  id: string;
  user_id: string;
  name: string;
  description: string;
  color: BookCoverColor;
  created_at: string;
  updated_at: string;
}

export interface CollectionWithCount extends Collection {
  book_count: number;
}

export interface Bookmark {
  id: string;
  user_id: string;
  book_id: string;
  page_number: number;
  label: string;
  note: string;
  position: number;
  color: HighlightColor;
  created_at: string;
  updated_at: string;
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Highlight {
  id: string;
  user_id: string;
  book_id: string;
  page_number: number;
  kind: HighlightKind;
  color: HighlightColor;
  selected_text: string;
  rects: NormalizedRect[];
  note: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface AnnotationPosition {
  x: number;
  y: number;
}

export interface Annotation {
  id: string;
  user_id: string;
  book_id: string;
  page_number: number;
  position: AnnotationPosition;
  content: string;
  color: HighlightColor;
  created_at: string;
  updated_at: string;
}

export interface Notebook {
  id: string;
  user_id: string;
  name: string;
  description: string;
  kind: NotebookKind;
  book_id: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: string;
  user_id: string;
  notebook_id: string;
  book_id: string | null;
  title: string;
  content: string;
  kind: NoteKind;
  page_number: number | null;
  tags: string[];
  source_highlight_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReadingSession {
  id: string;
  user_id: string;
  book_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  start_page: number | null;
  end_page: number | null;
  pages_read: number;
  created_at: string;
  updated_at: string;
}

export interface ReadingGoal {
  id: string;
  user_id: string;
  goal_type: GoalType;
  target_value: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DashboardData {
  profile: Profile;
  currentlyReading: BookWithProgress[];
  recentlyAdded: BookWithProgress[];
  recentlyOpened: BookWithProgress[];
  favorites: BookWithProgress[];
  totalBooks: number;
  completedBooks: number;
  pagesRead: number;
  todaySeconds: number;
  streak: number;
  weeklySeconds: number;
  dailyPagesGoal: number | null;
  todayPages: number;
}

export interface NotebookWithMeta extends Notebook {
  book_title: string | null;
  note_count: number;
}

export interface NoteWithMeta extends Note {
  notebook_name: string;
  book_title: string | null;
}

export interface BookListQuery {
  q?: string;
  sort: BookSort;
  filter: BookFilter;
  collectionId?: string;
  page: number;
}

export interface BookListResult {
  books: BookWithProgress[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
  fieldErrors?: Record<string, string[]>;
}

export interface HighlightWithBook extends Highlight {
  book_title: string;
  book_author: string;
}

export interface BookmarkWithBook extends Bookmark {
  book_title: string;
  book_author: string;
}

export interface SessionWithBook extends ReadingSession {
  book_title: string;
  book_author: string;
  book_cover_color: BookCoverColor;
}

export interface SearchResults {
  query: string;
  books: BookWithProgress[];
  collections: Collection[];
  notes: NoteWithSearchMeta[];
  highlights: HighlightWithBook[];
  bookmarks: BookmarkWithBook[];
}

export interface NoteWithSearchMeta extends Note {
  book_title: string | null;
}
