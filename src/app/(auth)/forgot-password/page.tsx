import type { Metadata } from "next";
import { ConfigNotice } from "@/components/auth/config-notice";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { isSupabaseConfigured } from "@/lib/supabase-config";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Request a secure password reset link for your LIBRARY account.",
};

export default function ForgotPasswordPage() {
  return isSupabaseConfigured() ? <ForgotPasswordForm /> : <ConfigNotice />;
}
