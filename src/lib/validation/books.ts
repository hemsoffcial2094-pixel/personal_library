import { z } from "zod";
import { BOOK_COVER_COLOR_KEYS, HARD_MAX_UPLOAD_BYTES } from "@/lib/constants";

export const uuidSchema = z.string().uuid("Invalid identifier.");

export const uploadUrlRequestSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, "Choose a PDF file.")
    .max(255, "File name is too long.")
    .refine((name) => name.toLowerCase().endsWith(".pdf"), "Only PDF files are supported."),
  fileSize: z
    .number()
    .int()
    .positive("The file is empty.")
    .max(HARD_MAX_UPLOAD_BYTES, "The file is larger than the 50 MB storage limit."),
  includeCover: z.boolean(),
});
export type UploadUrlRequestValues = z.infer<typeof uploadUrlRequestSchema>;

const coverColorSchema = z.enum(BOOK_COVER_COLOR_KEYS, { message: "Choose a cover color." });

export const bookCommitSchema = z.object({
  id: uuidSchema,
  title: z.string().trim().min(1, "Enter a title.").max(300, "Title is too long."),
  author: z.string().trim().max(200, "Author name is too long."),
  description: z.string().trim().max(4000, "Description is too long."),
  genre: z.string().trim().max(80, "Genre is too long."),
  publishedYear: z
    .number()
    .int()
    .min(1, "Enter a year after 1 AD.")
    .max(2100, "Enter a valid year.")
    .nullable(),
  coverColor: coverColorSchema,
  pageCount: z.number().int().min(1, "The PDF has no pages.").max(20000, "The PDF has too many pages."),
  fileSize: z
    .number()
    .int()
    .positive("The file is empty.")
    .max(HARD_MAX_UPLOAD_BYTES, "The file is larger than the storage limit."),
  storagePath: z.string().min(5).max(400),
  coverPath: z.string().min(5).max(400).nullable(),
  collectionId: uuidSchema.nullable(),
});
export type BookCommitValues = z.infer<typeof bookCommitSchema>;

export const bookUpdateSchema = z.object({
  bookId: uuidSchema,
  title: z.string().trim().min(1, "Enter a title.").max(300, "Title is too long."),
  author: z.string().trim().max(200, "Author name is too long."),
  description: z.string().trim().max(4000, "Description is too long."),
  genre: z.string().trim().max(80, "Genre is too long."),
  publishedYear: z
    .number()
    .int()
    .min(1, "Enter a year after 1 AD.")
    .max(2100, "Enter a valid year.")
    .nullable(),
  coverColor: coverColorSchema,
});
export type BookUpdateValues = z.infer<typeof bookUpdateSchema>;

export const setFavoriteSchema = z.object({
  bookId: uuidSchema,
  isFavorite: z.boolean(),
});

export const bulkFavoriteSchema = z.object({
  bookIds: z.array(uuidSchema).min(1, "Select at least one book.").max(200),
  isFavorite: z.boolean(),
});

export const bulkDeleteSchema = z.object({
  bookIds: z.array(uuidSchema).min(1, "Select at least one book.").max(100),
});

export const collectionFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a collection name.").max(80, "Use no more than 80 characters."),
  description: z.string().trim().max(500, "Description is too long."),
  color: coverColorSchema,
});
export type CollectionFormValues = z.infer<typeof collectionFormSchema>;

export const collectionUpdateSchema = collectionFormSchema.extend({ collectionId: uuidSchema });
export type CollectionUpdateValues = z.infer<typeof collectionUpdateSchema>;

export const collectionIdSchema = z.object({ collectionId: uuidSchema });

export const addBooksToCollectionSchema = z.object({
  collectionId: uuidSchema,
  bookIds: z.array(uuidSchema).min(1, "Select at least one book.").max(200),
});

export const removeBooksFromCollectionSchema = z.object({
  collectionId: uuidSchema,
  bookIds: z.array(uuidSchema).min(1, "Select at least one book.").max(200),
});
