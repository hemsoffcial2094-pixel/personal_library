import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { clientIpFromHeaders, hashIdentifier, rateLimitIdentifier } from "@/lib/security";

export interface RateLimitRule {
  action: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitOutcome {
  allowed: boolean;
  retryAfterSeconds: number;
  /** True when the persistent limiter could not be reached. Callers fail closed. */
  unavailable: boolean;
}

export const RATE_LIMIT_MESSAGE = "Too many requests. Wait a moment and try again.";

/** Read the caller IP from the current request headers (server actions and route handlers). */
export async function currentClientIp(): Promise<string> {
  try {
    const store = await headers();
    return clientIpFromHeaders(store);
  } catch {
    return "unknown";
  }
}

function buildKey(action: string, identifier: string): string {
  return `${action}:${hashIdentifier(rateLimitIdentifier(identifier))}`;
}

/**
 * Consume one hit from the persistent PostgreSQL rate limiter for every rule.
 * All rules are checked; the strictest blocked rule wins.
 */
export async function consumeRateLimits(
  supabase: SupabaseClient,
  rules: RateLimitRule[],
): Promise<RateLimitOutcome> {
  let allowed = true;
  let retryAfterSeconds = 0;
  let unavailable = false;

  for (const rule of rules) {
    try {
      const { data, error } = await supabase.rpc("consume_rate_limit", {
        p_key: buildKey(rule.action, rule.identifier),
        p_limit: rule.limit,
        p_window_seconds: rule.windowSeconds,
      });
      if (error || !data || typeof data !== "object") {
        unavailable = true;
        allowed = false;
        continue;
      }
      const result = data as { allowed?: boolean; reset_at?: string };
      if (result.allowed !== true) {
        allowed = false;
        const resetAt = result.reset_at ? Date.parse(result.reset_at) : Number.NaN;
        const wait = Number.isFinite(resetAt) ? Math.ceil((resetAt - Date.now()) / 1000) : rule.windowSeconds;
        retryAfterSeconds = Math.max(retryAfterSeconds, Math.max(1, Math.min(wait, rule.windowSeconds)));
      }
    } catch {
      unavailable = true;
      allowed = false;
    }
  }

  return { allowed, retryAfterSeconds, unavailable };
}

export { buildKey as buildRateLimitKey };
