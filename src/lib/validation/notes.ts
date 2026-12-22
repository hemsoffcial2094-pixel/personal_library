import { z } from "zod";
import { uuidSchema } from "@/lib/validation/books";

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

export const notebookFormSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a notebook name.").max(80, "Use no more than 80 characters."),
    description: z.string().trim().max(500, "Description is too long."),
    kind: z.enum(["general", "book"], { message: "Choose a notebook type." }),
    bookId: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.kind === "book" && !isUuid(values.bookId)) {
      ctx.addIssue({ code: "custom", path: ["bookId"], message: "Choose a book for this notebook." });
    }
  });
export type NotebookFormValues = z.infer<typeof notebookFormSchema>;

export const notebookUpdateSchema = z.object({
  notebookId: uuidSchema,
  name: z.string().trim().min(1, "Enter a notebook name.").max(80, "Use no more than 80 characters."),
  description: z.string().trim().max(500, "Description is too long."),
});
export type NotebookUpdateValues = z.infer<typeof notebookUpdateSchema>;

export const noteFormSchema = z
  .object({
    id: z.string().optional(),
    notebookId: uuidSchema,
    bookId: z.string(),
    pageNumber: z.string(),
    title: z.string().trim().min(1, "Give this note a title.").max(300, "Title is too long."),
    content: z.string().max(100000, "Note is too long."),
    kind: z.enum(["note", "quotation", "highlight"], { message: "Choose a note type." }),
    tagsInput: z.string().max(600, "Tags are too long."),
    sourceHighlightId: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.bookId !== "" && !isUuid(values.bookId)) {
      ctx.addIssue({ code: "custom", path: ["bookId"], message: "Choose a valid book." });
    }
    if (values.pageNumber !== "") {
      const page = Number(values.pageNumber);
      if (!Number.isInteger(page) || page < 1 || page > 200000) {
        ctx.addIssue({ code: "custom", path: ["pageNumber"], message: "Enter a valid page number." });
      }
    }
    if (values.sourceHighlightId && !isUuid(values.sourceHighlightId)) {
      ctx.addIssue({ code: "custom", path: ["sourceHighlightId"], message: "Invalid source highlight." });
    }
  });
export type NoteFormValues = z.infer<typeof noteFormSchema>;

export const quickNoteSchema = z.object({
  notebookId: uuidSchema,
  title: z.string().trim().min(1, "Give this note a title.").max(300, "Title is too long."),
  content: z.string().max(100000, "Note is too long."),
  tagsInput: z.string().max(600, "Tags are too long."),
});
export type QuickNoteValues = z.infer<typeof quickNoteSchema>;

export const saveHighlightAsNoteSchema = z.object({
  highlightId: uuidSchema,
  notebookId: uuidSchema,
});

export const noteIdSchema = z.object({ id: uuidSchema });
export const notebookIdSchema = z.object({ id: uuidSchema });
