import "server-only";
import * as Sentry from "@sentry/nextjs";

export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code: unknown }).code ?? "");
  }
  return "";
}

/** Log a sanitized message and report the exception to Sentry (no PII is attached). */
export function reportServerError(context: string, error: unknown, requestId?: string): string {
  const message = describeError(error);
  const code = errorCode(error);
  console.error(`[${context}]${requestId ? ` requestId=${requestId}` : ""}${code ? ` (${code})` : ""} ${message}`);
  Sentry.captureException(error instanceof Error ? error : new Error(message), {
    tags: { area: context, ...(requestId ? { request_id: requestId } : {}) },
  });
  return message;
}
