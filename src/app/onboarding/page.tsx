import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/shared/logo";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { requireUser } from "@/server/auth/guards";
import { DEFAULT_DAILY_GOAL_MINUTES } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Set up your reading room",
  description: "Choose your name, daily reading goal and reading background.",
};

export default async function OnboardingPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, onboarding_completed, daily_goal_minutes")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.onboarding_completed) redirect("/dashboard");

  const fallbackName = (user.displayName || user.email.split("@")[0] || "Reader").slice(0, 80);

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <span className="text-xs text-muted-foreground">{user.email}</span>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-5 py-8 sm:px-8">
        <div className="w-full rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-10">
          <p className="eyebrow mb-3">One small step</p>
          <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-5xl">
            Set up your reading room
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
            Tell us how you like to read. We use this to shape your daily goal, your stats and the reader background.
          </p>
          <div className="mt-8">
            <OnboardingForm
              initialName={(profile?.display_name as string | undefined) || fallbackName}
              initialGoalMinutes={(profile?.daily_goal_minutes as number | undefined) ?? DEFAULT_DAILY_GOAL_MINUTES}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
