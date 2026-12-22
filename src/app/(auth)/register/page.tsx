import type { Metadata } from "next";
import { ConfigNotice } from "@/components/auth/config-notice";
import { RegisterForm } from "@/components/auth/register-form";
import { isSupabaseConfigured } from "@/lib/supabase-config";

export const metadata: Metadata = {
  title: "Create your library",
  description: "Create a private LIBRARY account for your PDF books, highlights and notes.",
};

export default function RegisterPage() {
  return isSupabaseConfigured() ? <RegisterForm /> : <ConfigNotice />;
}
