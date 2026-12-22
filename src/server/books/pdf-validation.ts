import { createHash } from "node:crypto";

export interface PdfValidationSuccess {
  ok: true;
  checksum: string;
  size: number;
  version: string;
}

export interface ValidationFailure {
  ok: false;
  reason:
    | "empty"
    | "too_large"
    | "size_mismatch"
    | "not_pdf"
    | "truncated"
    | "not_jpeg"
    | "cover_too_large";
  message: string;
}

export type PdfValidationResult = PdfValidationSuccess | ValidationFailure;

function tailText(bytes: Uint8Array, count: number): string {
  const start = Math.max(0, bytes.length - count);
  return new TextDecoder("latin1").decode(bytes.subarray(start));
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Validate the actual bytes of an uploaded PDF. MIME type and file extension
 * are never trusted. The header must be "%PDF-x.y" within the first 1024 bytes
 * and the end-of-file marker must appear near the end.
 */
export function validatePdfUpload(
  bytes: Uint8Array,
  options: { maxBytes: number; expectedSize?: number },
): PdfValidationResult {
  if (bytes.length === 0) {
    return { ok: false, reason: "empty", message: "The file is empty." };
  }
  if (options.expectedSize !== undefined && bytes.length !== options.expectedSize) {
    return { ok: false, reason: "size_mismatch", message: "The uploaded file size does not match the request." };
  }
  if (bytes.length > options.maxBytes) {
    return { ok: false, reason: "too_large", message: "The PDF is larger than the upload limit." };
  }
  if (bytes.length < 64) {
    return { ok: false, reason: "not_pdf", message: "The file is not a valid PDF." };
  }

  const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(1024, bytes.length)));
  const headerIndex = head.indexOf("%PDF-");
  if (headerIndex < 0) {
    return { ok: false, reason: "not_pdf", message: "The file is not a valid PDF." };
  }
  const headerMatch = /^%PDF-(\d\.\d)/.exec(head.slice(headerIndex));
  if (!headerMatch) {
    return { ok: false, reason: "not_pdf", message: "The file is not a valid PDF." };
  }

  const tail = tailText(bytes, 2048);
  if (!tail.includes("%%EOF")) {
    return { ok: false, reason: "truncated", message: "The PDF is incomplete or damaged." };
  }

  return { ok: true, checksum: sha256Hex(bytes), size: bytes.length, version: headerMatch[1] };
}

/** Validate a client-generated cover thumbnail by magic bytes, not by MIME type. */
export function validateCoverUpload(bytes: Uint8Array, maxBytes: number): { ok: true; size: number } | ValidationFailure {
  if (bytes.length === 0) return { ok: false, reason: "empty", message: "The cover is empty." };
  if (bytes.length > maxBytes) return { ok: false, reason: "cover_too_large", message: "The cover is too large." };
  const jpeg = bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const endsWithEoi = bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  if (!jpeg || !endsWithEoi) {
    return { ok: false, reason: "not_jpeg", message: "The cover image is not a valid JPEG." };
  }
  return { ok: true, size: bytes.length };
}
