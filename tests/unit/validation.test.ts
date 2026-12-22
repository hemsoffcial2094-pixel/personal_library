import { describe, expect, it } from "vitest";
import { bookCommitSchema, bookUpdateSchema, collectionFormSchema } from "@/lib/validation/books";
import { onboardingSchema, profileSettingsSchema, readingGoalFormSchema, deleteAccountSchema } from "@/lib/validation/settings";
import { highlightCreateSchema, progressSchema, rectSchema } from "@/lib/validation/reader";
import { noteFormSchema } from "@/lib/validation/notes";
import { sanitizeRedirectPath, parseTags, truncate, initials } from "@/lib/utils";
import { formatDuration, formatPercent, formatFileSize, formatRelativeDay } from "@/lib/format";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("book validation", () => {
  it("accepts a valid book commit", () => {
    const result = bookCommitSchema.safeParse({
      id: UUID,
      title: "  Meditations  ",
      author: "Marcus Aurelius",
      description: "",
      genre: "Philosophy",
      publishedYear: 180,
      coverColor: "umber",
      pageCount: 254,
      fileSize: 1024,
      storagePath: `${UUID}/${UUID}.pdf`,
      coverPath: null,
      collectionId: null,
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.title).toBe("Meditations");
  });

  it("rejects bad years, empty titles and large files", () => {
    const base = {
      id: UUID,
      title: "",
      author: "",
      description: "",
      genre: "",
      publishedYear: 3000,
      coverColor: "umber",
      pageCount: 0,
      fileSize: 60 * 1024 * 1024,
      storagePath: "path",
      coverPath: null,
      collectionId: null,
    };
    const result = bookCommitSchema.safeParse(base);
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      expect(fields.title).toBeDefined();
      expect(fields.publishedYear).toBeDefined();
      expect(fields.fileSize).toBeDefined();
    }
  });

  it("validates book updates and collection forms", () => {
    expect(bookUpdateSchema.safeParse({ bookId: "not-a-uuid", title: "x", author: "", description: "", genre: "", publishedYear: null, coverColor: "nope" }).success).toBe(false);
    expect(collectionFormSchema.safeParse({ name: "Essays", description: "Long reads", color: "forest" }).success).toBe(true);
    expect(collectionFormSchema.safeParse({ name: "", description: "", color: "forest" }).success).toBe(false);
  });
});

describe("reader validation", () => {
  it("accepts valid reading progress and rejects out-of-range values", () => {
    expect(progressSchema.safeParse({ bookId: UUID, page: 12, totalPages: 200, seconds: 45, position: 0.4 }).success).toBe(true);
    expect(progressSchema.safeParse({ bookId: UUID, page: 0, totalPages: 200, seconds: 45, position: 0.4 }).success).toBe(false);
    expect(progressSchema.safeParse({ bookId: UUID, page: 12, totalPages: 200, seconds: 500, position: 0.4 }).success).toBe(false);
    expect(progressSchema.safeParse({ bookId: UUID, page: 12, totalPages: 200, seconds: 45, position: 1.5 }).success).toBe(false);
  });

  it("rejects highlight rects that extend past the page", () => {
    expect(rectSchema.safeParse({ x: 0.9, y: 0.1, w: 0.2, h: 0.1 }).success).toBe(false);
    expect(rectSchema.safeParse({ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }).success).toBe(true);
  });

  it("requires selected text and at least one rect for a highlight", () => {
    const base = {
      bookId: UUID,
      pageNumber: 3,
      kind: "highlight",
      color: "amber",
      selectedText: "A passage",
      rects: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.05 }],
      note: "",
      tags: [],
    };
    expect(highlightCreateSchema.safeParse(base).success).toBe(true);
    expect(highlightCreateSchema.safeParse({ ...base, selectedText: "  " }).success).toBe(false);
    expect(highlightCreateSchema.safeParse({ ...base, rects: [] }).success).toBe(false);
    expect(highlightCreateSchema.safeParse({ ...base, kind: "scribble" }).success).toBe(false);
  });
});

describe("settings validation", () => {
  it("validates onboarding and profile settings", () => {
    expect(onboardingSchema.safeParse({ displayName: "Ada", dailyGoalMinutes: 20, readingTheme: "paper", timezone: "Europe/London" }).success).toBe(true);
    expect(onboardingSchema.safeParse({ displayName: "A", dailyGoalMinutes: 20, readingTheme: "paper", timezone: "UTC" }).success).toBe(false);
    expect(profileSettingsSchema.safeParse({ displayName: "Ada", dailyGoalMinutes: 1, readingTheme: "paper", timezone: "UTC" }).success).toBe(false);
    expect(profileSettingsSchema.safeParse({ displayName: "Ada", dailyGoalMinutes: 20, readingTheme: "neon", timezone: "UTC" }).success).toBe(false);
    expect(profileSettingsSchema.safeParse({ displayName: "Ada", dailyGoalMinutes: 20, readingTheme: "sepia", timezone: "Mars/Olympus" }).success).toBe(false);
  });

  it("requires a matching email confirmation for account deletion", () => {
    expect(deleteAccountSchema.safeParse({ email: "ada@example.com", confirmation: "ADA@example.com", password: "secret" }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ email: "ada@example.com", confirmation: "grace@example.com", password: "secret" }).success).toBe(false);
  });

  it("validates reading goal targets", () => {
    expect(readingGoalFormSchema.safeParse({ goalType: "daily_pages", targetValue: 20 }).success).toBe(true);
    expect(readingGoalFormSchema.safeParse({ goalType: "daily_pages", targetValue: 0 }).success).toBe(false);
    expect(readingGoalFormSchema.safeParse({ goalType: "hourly", targetValue: 10 }).success).toBe(false);
  });
});

describe("note validation", () => {
  it("accepts a valid note and rejects invalid page numbers or book ids", () => {
    const base = {
      notebookId: UUID,
      bookId: "",
      pageNumber: "",
      title: "Idea",
      content: "Some text",
      kind: "note",
      tagsInput: "focus, memory",
    };
    expect(noteFormSchema.safeParse(base).success).toBe(true);
    expect(noteFormSchema.safeParse({ ...base, pageNumber: "0" }).success).toBe(false);
    expect(noteFormSchema.safeParse({ ...base, bookId: "nope" }).success).toBe(false);
    expect(noteFormSchema.safeParse({ ...base, pageNumber: "12", bookId: UUID }).success).toBe(true);
  });
});

describe("utility helpers", () => {
  it("only allows safe same-origin redirect paths", () => {
    expect(sanitizeRedirectPath("/books?sort=added")).toBe("/books?sort=added");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(sanitizeRedirectPath(undefined, "/login")).toBe("/login");
  });

  it("parses, normalizes and de-duplicates tags", () => {
    expect(parseTags("#Focus, memory, focus,  Deep   Work ")).toEqual(["focus", "memory", "deep work"]);
    expect(parseTags("")).toEqual([]);
  });

  it("truncates and builds initials cleanly", () => {
    expect(truncate("  a   long   sentence  ", 10)).toBe("a long se…");
    expect(truncate("short", 10)).toBe("short");
    expect(initials("Ada Lovelace Byron")).toBe("AL");
    expect(initials("")).toBe("L");
  });

  it("formats durations, sizes and percentages for display", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(30)).toBe("<1m");
    expect(formatDuration(3600)).toBe("1h");
    expect(formatDuration(3900)).toBe("1h 5m");
    expect(formatPercent(42.4)).toBe("42%");
    expect(formatPercent(140)).toBe("100%");
    expect(formatFileSize(0)).toBe("0 KB");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatFileSize(20 * 1024 * 1024)).toBe("20 MB");
    expect(formatRelativeDay(null)).toBe("Never");
  });
});
