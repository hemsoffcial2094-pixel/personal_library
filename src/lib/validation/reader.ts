import { z } from "zod";
import { HIGHLIGHT_COLOR_KEYS } from "@/lib/constants";
import { uuidSchema } from "@/lib/validation/books";

export const highlightColorSchema = z.enum(HIGHLIGHT_COLOR_KEYS, { message: "Choose a color." });

export const progressSchema = z.object({
  bookId: uuidSchema,
  page: z.number().int().min(1, "Page must be at least 1.").max(200000),
  totalPages: z.number().int().min(0).max(200000),
  seconds: z.number().int().min(0).max(120),
  position: z.number().min(0).max(1),
});

export const rectSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    w: z.number().min(0).max(1),
    h: z.number().min(0).max(1),
  })
  .refine((rect) => rect.x + rect.w <= 1.0001 && rect.y + rect.h <= 1.0001, {
    message: "Highlight coordinates are outside the page.",
  });

export const bookmarkCreateSchema = z.object({
  bookId: uuidSchema,
  pageNumber: z.number().int().min(1, "Page must be at least 1.").max(200000),
  label: z.string().trim().min(1, "Add a label for this bookmark.").max(120, "Label is too long."),
  note: z.string().trim().max(2000, "Note is too long.").optional(),
  position: z.number().min(0).max(1),
  color: highlightColorSchema,
});
export type BookmarkCreateValues = z.infer<typeof bookmarkCreateSchema>;

export const highlightCreateSchema = z.object({
  bookId: uuidSchema,
  pageNumber: z.number().int().min(1).max(200000),
  kind: z.enum(["highlight", "underline"]),
  color: highlightColorSchema,
  selectedText: z.string().trim().min(1, "Select some text first.").max(5000, "Selection is too long."),
  rects: z.array(rectSchema).min(1, "Select some text first.").max(300),
  note: z.string().trim().max(5000, "Note is too long."),
  tags: z.array(z.string().trim().min(1).max(32)).max(20, "Use no more than 20 tags."),
});
export type HighlightCreateValues = z.infer<typeof highlightCreateSchema>;

export const annotationCreateSchema = z.object({
  bookId: uuidSchema,
  pageNumber: z.number().int().min(1).max(200000),
  content: z.string().trim().min(1, "Write a note first.").max(5000, "Note is too long."),
  color: highlightColorSchema,
  position: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  }),
});
export type AnnotationCreateValues = z.infer<typeof annotationCreateSchema>;

export const recordIdSchema = z.object({ id: uuidSchema });
