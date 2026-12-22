import "server-only";
import type { ZodError } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionResult } from "@/types";
import { getAuthenticatedContext, type AuthUser } from "@/server/auth/guards";
import { describeError, reportServerError } from "@/server/logger";
import { getSupabasePublicConfig } from "@/lib/supabase-config";

export type ActionContext = { supabase: SupabaseClient; user: AuthUser };

export async function getActionContext(): Promise<ActionContext | null> {
  try {
    return await getAuthenticatedContext();
  } catch (error) {
    reportServerError("action.auth", error);
    return null;
  }
}

export function sessionExpired<T = never>(): ActionResult<T> {
  return { ok: false, error: "Your session has expired. Sign in again and retry." };
}

export function validationFailure<T = never>(error: ZodError): ActionResult<T> {
  const flat = error.flatten();
  const fieldErrors: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(flat.fieldErrors)) {
    if (Array.isArray(messages) && messages.length > 0) fieldErrors[key] = messages.map(String);
  }
  const firstMessage =
    Object.values(fieldErrors)[0]?.[0] ?? flat.formErrors[0] ?? "Please check the highlighted fields.";
  return { ok: false, error: firstMessage, fieldErrors };
}

export function dbErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code: unknown }).code ?? "");
  }
  return "";
}

export function failure<T = never>(
  context: string,
  error: unknown,
  fallback: string,
  codeMessages: Record<string, string> = {},
): ActionResult<T> {
  const code = dbErrorCode(error);
  if (code && codeMessages[code]) {
    reportServerError(context, error);
    return { ok: false, error: codeMessages[code] };
  }
  const message = describeError(error);
  if (/duplicate key|unique constraint/i.test(message)) {
    reportServerError(context, error);
    return { ok: false, error: codeMessages["23505"] ?? fallback };
  }
  reportServerError(context, error);
  return { ok: false, error: fallback };
}

export function configError<T = never>(): ActionResult<T> {
  return {
    ok: false,
    error: "The server is not fully configured. Add the missing Supabase environment variables and retry.",
  };
}

export function assertSupabaseConfigured(): boolean {
  try {
    getSupabasePublicConfig();
    return true;
  } catch {
    return false;
  }
}
