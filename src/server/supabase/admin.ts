import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/supabase-config";
import { getAdminSecretKey } from "@/server/config";

/**
 * Service-role client. Import this module only from server-only code paths
 * (account deletion, storage cleanup). It bypasses RLS, so every call must be
 * preceded by an explicit authorization check.
 */
export function createAdminClient() {
  const secretKey = getAdminSecretKey();
  if (!secretKey) {
    throw new Error(
      "Account administration is not configured. Add SUPABASE_SECRET_KEY to the server environment.",
    );
  }
  const { url } = getSupabasePublicConfig();

  return createSupabaseClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
