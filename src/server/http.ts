import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security";

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
export const MAX_JSON_BODY_BYTES = 16 * 1024;

/** Use the proxy-injected request id when valid, otherwise generate a fresh one. */
export function getRequestId(request: Request): string {
  const existing = request.headers.get("x-request-id");
  if (existing && REQUEST_ID_PATTERN.test(existing)) return existing;
  return crypto.randomUUID();
}

/** Structured, safe API error. Never includes SQL messages or stack traces. */
export function apiError(request: Request, status: number, code: string, message: string): NextResponse {
  const requestId = getRequestId(request);
  return NextResponse.json(
    { ok: false, code, error: message, requestId },
    { status, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
  );
}

export function apiOk(request: Request, data: unknown): NextResponse {
  const requestId = getRequestId(request);
  return NextResponse.json(
    { ok: true, data },
    { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
  );
}

export function rejectUnsafeOrigin(request: Request): NextResponse | null {
  if (isSameOriginRequest(request)) return null;
  return apiError(request, 403, "bad_origin", "This request did not come from this site.");
}

/** Read a JSON body with a hard byte limit. Rejects oversized or malformed payloads. */
export async function readJsonBody(
  request: Request,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; code: string; message: string }> {
  const declared = Number.parseInt(request.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, status: 413, code: "payload_too_large", message: "The request body is too large." };
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, status: 400, code: "invalid_body", message: "The request body could not be read." };
  }
  if (new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, status: 413, code: "payload_too_large", message: "The request body is too large." };
  }
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return { ok: false, status: 400, code: "invalid_body", message: "The request body must be a JSON object." };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, code: "invalid_json", message: "The request body is not valid JSON." };
  }
}
