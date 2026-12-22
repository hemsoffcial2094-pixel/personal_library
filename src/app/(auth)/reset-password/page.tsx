import type { Metadata } from "next";
import { ConfigNotice } from "@/components/auth/config-notice";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { isSupabaseConfigured } from "@/lib/supabase-config";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: "Set a new password for your LIBRARY account.",
};

export default function ResetPasswordPage() {
  return isSupabaseConfigured() ? <ResetPasswordForm /> : <ConfigNotice />;
}
