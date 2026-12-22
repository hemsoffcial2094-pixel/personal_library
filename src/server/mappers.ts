import type { Annotation, AnnotationPosition, Bookmark, Highlight, NormalizedRect, Note, Notebook } from "@/types";
import type { HighlightColor } from "@/lib/constants";
import { sanitizeRects } from "@/lib/pdf/geometry";

type Row = Record<string, unknown>;

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value === null || value === undefined ? fallback : String(value);
}

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nullableStr(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * Database column names follow the backend contract (title, position_data,
 * page_reference, ...). UI types keep their existing shape and are mapped here.
 */

export function mapBookmarkRow(row: Row): Bookmark {
  return {
    id: str(row.id),
    user_id: str(row.user_id),
    book_id: str(row.book_id),
    page_number: num(row.page_number),
    label: str(row.title),
    note: str(row.note),
    position: num(row.position),
    color: str(row.color, "amber") as HighlightColor,
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapHighlightRow(row: Row): Highlight {
  return {
    id: str(row.id),
    user_id: str(row.user_id),
    book_id: str(row.book_id),
    page_number: num(row.page_number),
    kind: str(row.kind, "highlight") === "underline" ? "underline" : "highlight",
    color: str(row.color, "amber") as HighlightColor,
    selected_text: str(row.selected_text),
    rects: sanitizeRects(row.position_data as NormalizedRect[]),
    note: str(row.note),
    tags: Array.isArray(row.tags) ? (row.tags as unknown[]).map((tag) => String(tag)) : [],
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapAnnotationRow(row: Row): Annotation {
  const raw = (row.position_data ?? {}) as Record<string, unknown>;
  const position: AnnotationPosition = { x: num(raw.x), y: num(raw.y) };
  return {
    id: str(row.id),
    user_id: str(row.user_id),
    book_id: str(row.book_id),
    page_number: num(row.page_number),
    position,
    content: str(row.content),
    color: str(row.color, "amber") as HighlightColor,
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapNotebookRow(row: Row): Notebook {
  return {
    id: str(row.id),
    user_id: str(row.user_id),
    name: str(row.title),
    description: str(row.description),
    kind: str(row.kind, "general") === "book" ? "book" : "general",
    book_id: nullableStr(row.book_id),
    is_default: row.is_default === true,
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapNoteRow(row: Row): Note {
  const reference = row.page_reference ?? row.page_number ?? null;
  return {
    id: str(row.id),
    user_id: str(row.user_id),
    notebook_id: str(row.notebook_id),
    book_id: nullableStr(row.book_id),
    title: str(row.title),
    content: str(row.content),
    kind: str(row.kind, "note") === "quotation" || str(row.kind) === "highlight" ? (str(row.kind) as Note["kind"]) : "note",
    page_number: reference === null || reference === undefined ? null : num(reference),
    tags: Array.isArray(row.tags) ? (row.tags as unknown[]).map((tag) => String(tag)) : [],
    source_highlight_id: nullableStr(row.source_highlight_id),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}
