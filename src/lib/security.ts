import { createHash } from "node:crypto";

/** Stable, non-reversible identifier used in rate-limit keys and audit metadata. */
export function hashIdentifier(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

/** Short prefix for audit metadata. Never store the raw email or IP. */
export function hashForAudit(value: string): string {
  return hashIdentifier(value).slice(0, 16);
}

const AUDIT_BLOCKED_KEYS = new Set([
  "password",
  "new_password",
  "token",
  "access_token",
  "refresh_token",
  "secret",
  "secret_key",
  "service_role",
  "authorization",
  "cookie",
  "cookies",
  "email",
  "content",
  "pdf",
  "file",
  "selected_text",
  "metadata_raw",
]);

/**
 * Keep audit metadata small and free of secrets or personal data.
 * Only shallow primitives and short string arrays pass through.
 */
export function sanitizeAuditMetadata(input: unknown): Record<string, string | number | boolean | string[]> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
  const output: Record<string, string | number | boolean | string[]> = {};
  let count = 0;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (count >= 12) break;
    const lowered = key.toLowerCase();
    if (AUDIT_BLOCKED_KEYS.has(lowered) || lowered.includes("password") || lowered.includes("token") || lowered.includes("secret")) {
      continue;
    }
    if (typeof value === "string") {
      output[key.slice(0, 40)] = value.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 128);
      count += 1;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      output[key.slice(0, 40)] = Math.trunc(value);
      count += 1;
    } else if (typeof value === "boolean") {
      output[key.slice(0, 40)] = value;
      count += 1;
    } else if (Array.isArray(value) && value.length <= 10 && value.every((item) => typeof item === "string")) {
      output[key.slice(0, 40)] = (value as string[]).map((item) => item.slice(0, 64));
      count += 1;
    }
  }
  return output;
}

const IP_PATTERN = /^[0-9a-fA-F:.]{2,45}$/;

/** Best-effort client IP from proxy headers. Only trusts well-formed addresses. */
export function clientIpFromHeaders(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for");
  const candidates = [
    forwarded?.split(",")[0]?.trim(),
    headers.get("x-real-ip")?.trim(),
    headers.get("cf-connecting-ip")?.trim(),
  ];
  for (const candidate of candidates) {
    if (candidate && IP_PATTERN.test(candidate)) return candidate;
  }
  return "unknown";
}

/** Validate that a browser request comes from the same origin (CSRF defense for route handlers). */
export function isSameOriginRequest(request: {
  url: string;
  headers: Pick<Headers, "get">;
}): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  if (!origin) {
    // Non-browser clients (and same-origin beacons) may omit Origin; require a JSON content type.
    const contentType = request.headers.get("content-type") ?? "";
    return contentType === "" || contentType.toLowerCase().startsWith("application/json");
  }
  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    return originUrl.protocol === requestUrl.protocol && originUrl.host === requestUrl.host;
  } catch {
    return false;
  }
}

/** Normalize an identifier for a rate-limit key. Empty values fall back to "anonymous". */
export function rateLimitIdentifier(value: string | null | undefined): string {
  const clean = (value ?? "").trim().toLowerCase();
  return clean.slice(0, 254) || "anonymous";
}
