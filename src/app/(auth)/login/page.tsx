import type { Metadata } from "next";
import { ConfigNotice } from "@/components/auth/config-notice";
import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/supabase-config";
import { sanitizeRedirectPath } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your private LIBRARY reading room.",
};

const ERROR_MESSAGES: Record<string, string> = {
  link: "That link is invalid or has expired. Request a new one and try again.",
  config: "The site is not connected to Supabase yet. Follow the setup steps below.",
  callback: "Sign in did not finish. Try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; deleted?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();

  if (!configured) {
    return <ConfigNotice />;
  }

  const nextPath = sanitizeRedirectPath(params.next, "/dashboard");
  const initialError = params.error ? ERROR_MESSAGES[params.error] ?? "Sign in did not finish. Try again." : null;

  return (
    <>
      {params.deleted === "1" ? (
        <div
          role="status"
          className="mb-6 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-sm leading-relaxed text-emerald-800 dark:text-emerald-200"
        >
          Your account and all its books, notes and reading data were permanently deleted.
        </div>
      ) : null}
      <LoginForm nextPath={nextPath} initialError={initialError} />
    </>
  );
}
