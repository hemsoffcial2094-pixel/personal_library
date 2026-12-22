import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "@/lib/supabase-config";

/** Hardened cookie attributes for the Supabase session cookies. */
export function hardenCookieOptions(options: Record<string, unknown> | undefined): Record<string, unknown> {
  return {
    ...(options ?? {}),
    path: typeof options?.path === "string" ? options.path : "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" ? true : Boolean(options?.secure),
  };
}

/**
 * Request-scoped Supabase client for Server Components, Server Actions and Route Handlers.
 * Uses the signed-in user's JWT, so PostgreSQL RLS is enforced on every query.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = getSupabasePublicConfig();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, hardenCookieOptions(options as Record<string, unknown>));
          }
        } catch {
          // Server Components cannot write cookies. src/proxy.ts refreshes the session.
        }
      },
    },
  });
}
