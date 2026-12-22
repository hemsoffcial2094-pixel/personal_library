import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { sanitizeRedirectPath } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase-config";
import { createClient } from "@/server/supabase/server";

const OTP_TYPES = new Set<EmailOtpType>(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

/**
 * Auth callback for PKCE codes and token-hash email links.
 * Exchanges the credential for a session cookie, then redirects to a safe internal path.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const nextPath = sanitizeRedirectPath(url.searchParams.get("next"), "/dashboard");

  const failureUrl = (reason: string) => {
    const target = new URL("/login", request.url);
    target.searchParams.set("error", reason);
    return NextResponse.redirect(target);
  };

  if (url.searchParams.get("error") || url.searchParams.get("error_description")) {
    return failureUrl("link");
  }
  if (!isSupabaseConfigured()) {
    return failureUrl("config");
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return failureUrl("link");
      return NextResponse.redirect(new URL(nextPath, request.url));
    }

    if (tokenHash && type && OTP_TYPES.has(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) return failureUrl("link");
      return NextResponse.redirect(new URL(nextPath, request.url));
    }

    return failureUrl("link");
  } catch {
    return failureUrl("callback");
  }
}
