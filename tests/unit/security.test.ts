import { describe, expect, it } from "vitest";
import { validateCoverUpload, validatePdfUpload, sha256Hex } from "@/server/books/pdf-validation";
import {
  clientIpFromHeaders,
  hashForAudit,
  hashIdentifier,
  isSameOriginRequest,
  rateLimitIdentifier,
  sanitizeAuditMetadata,
} from "@/lib/security";
import { renderMarkdown } from "@/lib/markdown";
import { bookUpdateSchema, collectionFormSchema } from "@/lib/validation/books";
import { bookmarkCreateSchema } from "@/lib/validation/reader";
import { expectedCoverPath, expectedPdfPath } from "@/lib/storage";

function pdfBytes(body = "1 0 obj\n<< /Type /Catalog >>\nendobj\n" + "% padding line for a realistic minimum size\n".repeat(2)): Uint8Array {
  return new TextEncoder().encode(`%PDF-1.7\n${body}trailer\n<< /Root 1 0 R >>\n%%EOF\n`);
}

const MAX = 1024 * 1024;

describe("PDF signature validation", () => {
  it("accepts a real PDF header and EOF marker and returns a SHA-256 checksum", () => {
    const bytes = pdfBytes();
    const result = validatePdfUpload(bytes, { maxBytes: MAX, expectedSize: bytes.length });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.version).toBe("1.7");
      expect(result.checksum).toMatch(/^[a-f0-9]{64}$/);
      expect(result.checksum).toBe(sha256Hex(bytes));
      expect(result.size).toBe(bytes.length);
    }
  });

  it("rejects a disguised file that only claims to be a PDF", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const result = validatePdfUpload(html, { maxBytes: MAX });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not_pdf");
  });

  it("rejects a PDF that is truncated (no %%EOF)", () => {
    const bytes = new TextEncoder().encode("%PDF-1.4\n" + "0".repeat(200));
    const result = validatePdfUpload(bytes, { maxBytes: MAX });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("truncated");
  });

  it("rejects empty, oversized and size-mismatched uploads", () => {
    expect(validatePdfUpload(new Uint8Array(), { maxBytes: MAX })).toMatchObject({ ok: false, reason: "empty" });
    expect(validatePdfUpload(pdfBytes("x".repeat(5000)), { maxBytes: 100 })).toMatchObject({ ok: false, reason: "too_large" });
    expect(validatePdfUpload(pdfBytes(), { maxBytes: MAX, expectedSize: 1 })).toMatchObject({ ok: false, reason: "size_mismatch" });
  });

  it("detects duplicate content deterministically", () => {
    expect(sha256Hex(pdfBytes("same"))).toBe(sha256Hex(pdfBytes("same")));
    expect(sha256Hex(pdfBytes("same"))).not.toBe(sha256Hex(pdfBytes("other")));
  });
});

describe("cover signature validation", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);

  it("accepts a real JPEG and rejects PNG text pretending to be JPEG", () => {
    expect(validateCoverUpload(jpeg, 1024).ok).toBe(true);
    const spoof = new TextEncoder().encode("not an image at all");
    expect(validateCoverUpload(spoof, 1024)).toMatchObject({ ok: false, reason: "not_jpeg" });
  });
});

describe("audit metadata sanitization", () => {
  it("removes secrets and personal data and truncates long values", () => {
    const cleaned = sanitizeAuditMetadata({
      password: "hunter2",
      access_token: "eyJ...",
      refreshToken: "abc",
      email: "ada@example.com",
      content: "private note text",
      reason: "user_requested",
      pages: 42.9,
      long: "x".repeat(500),
      nested: { password: "x" },
      tags: ["a", "b"],
    });
    expect(cleaned).toEqual({
      reason: "user_requested",
      pages: 42,
      long: "x".repeat(128),
      tags: ["a", "b"],
    });
    expect(JSON.stringify(cleaned)).not.toContain("ada@example.com");
    expect(JSON.stringify(cleaned)).not.toContain("hunter2");
  });
});

describe("rate-limit identifiers", () => {
  it("hashes identifiers so raw emails and IPs never reach the rate-limit table", () => {
    const hash = hashIdentifier("Ada@Example.com ");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(hashIdentifier("ada@example.com"));
    expect(hash).not.toContain("ada@example.com");
    expect(hashForAudit("ada@example.com")).toHaveLength(16);
    expect(rateLimitIdentifier("  ")).toBe("anonymous");
  });

  it("extracts only well-formed IP addresses from proxy headers", () => {
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    expect(clientIpFromHeaders(new Headers({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "not-an-ip; drop table" }))).toBe("unknown");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("cross-origin request checks", () => {
  it("accepts same-origin requests and rejects hostile origins", () => {
    expect(
      isSameOriginRequest({ url: "https://library.example/api/books", headers: new Headers({ origin: "https://library.example" }) }),
    ).toBe(true);
    expect(
      isSameOriginRequest({ url: "https://library.example/api/books", headers: new Headers({ origin: "https://evil.example" }) }),
    ).toBe(false);
    expect(
      isSameOriginRequest({
        url: "https://library.example/api/books",
        headers: new Headers({ origin: "https://library.example", "sec-fetch-site": "cross-site" }),
      }),
    ).toBe(false);
    expect(isSameOriginRequest({ url: "https://library.example/api/books", headers: new Headers() })).toBe(true);
    expect(
      isSameOriginRequest({
        url: "https://library.example/api/books",
        headers: new Headers({ "content-type": "application/x-www-form-urlencoded" }),
      }),
    ).toBe(false);
  });
});

describe("input hardening", () => {
  it("strips mass-assignment fields from updates", () => {
    const parsed = bookUpdateSchema.parse({
      bookId: "11111111-1111-4111-8111-111111111111",
      title: "Safe title",
      author: "",
      description: "",
      genre: "",
      publishedYear: null,
      coverColor: "umber",
      user_id: "22222222-2222-4222-8222-222222222222",
      storage_path: "../../other-user/file.pdf",
      is_favorite: true,
      status: "completed",
    });
    expect("user_id" in parsed).toBe(false);
    expect("storage_path" in parsed).toBe(false);
    expect("is_favorite" in parsed).toBe(false);
    expect("status" in parsed).toBe(false);
  });

  it("strips unexpected fields from collection input", () => {
    const parsed = collectionFormSchema.parse({ name: "Essays", description: "", color: "forest", user_id: "attacker" });
    expect("user_id" in parsed).toBe(false);
  });

  it("rejects oversized bookmark labels and notes and accepts a normal bookmark", () => {
    const base = {
      bookId: "11111111-1111-4111-8111-111111111111",
      pageNumber: 3,
      label: "Page 3",
      position: 0.5,
      color: "amber" as const,
    };
    expect(bookmarkCreateSchema.safeParse(base).success).toBe(true);
    expect(bookmarkCreateSchema.safeParse({ ...base, label: "x".repeat(121) }).success).toBe(false);
    expect(bookmarkCreateSchema.safeParse({ ...base, note: "x".repeat(2001) }).success).toBe(false);
    expect(bookmarkCreateSchema.safeParse({ ...base, position: 2 }).success).toBe(false);
  });

  it("keeps storage paths inside the signed-in user's folder", () => {
    const user = "11111111-1111-4111-8111-111111111111";
    const book = "22222222-2222-4222-8222-222222222222";
    expect(expectedPdfPath(user, book)).toBe(`${user}/${book}.pdf`);
    expect(expectedCoverPath(user, book)).toBe(`${user}/${book}.cover.jpg`);
    expect(expectedPdfPath(user, book)).not.toContain("..");
  });

  it("renders untrusted Markdown as escaped text, never executable HTML", () => {
    const html = renderMarkdown(
      '<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n[click](javascript:alert(1))\n[ok](https://example.com)',
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toMatch(/href="javascript/i);
    expect(html).not.toContain('<a href="javascript');
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });
});
