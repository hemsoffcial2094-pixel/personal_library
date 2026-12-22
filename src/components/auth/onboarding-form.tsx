"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Clock3 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { onboardingSchema, type OnboardingValues } from "@/lib/validation/settings";
import { READING_THEMES, TIMEZONE_FALLBACKS, DEFAULT_DAILY_GOAL_MINUTES } from "@/lib/constants";
import { completeOnboardingAction } from "@/server/actions/auth";

export function OnboardingForm({
  initialName,
  initialGoalMinutes = DEFAULT_DAILY_GOAL_MINUTES,
}: {
  initialName: string;
  initialGoalMinutes?: number;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [browserTimeZone, setBrowserTimeZone] = useState<string>("UTC");

  useEffect(() => {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (zone) setBrowserTimeZone(zone);
    } catch {
      setBrowserTimeZone("UTC");
    }
  }, []);

  const timezones = useMemo(() => {
    const set = new Set<string>([...TIMEZONE_FALLBACKS, browserTimeZone]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [browserTimeZone]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      displayName: initialName.slice(0, 80),
      dailyGoalMinutes: initialGoalMinutes,
      readingTheme: "paper",
      timezone: "UTC",
    },
  });

  useEffect(() => {
    if (browserTimeZone) setValue("timezone", browserTimeZone);
  }, [browserTimeZone, setValue]);

  const selectedTheme = watch("readingTheme");
  const selectedTimezone = watch("timezone");

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await completeOnboardingAction(values);
      if (!result.ok) {
        setFormError(result.error ?? "Could not save your profile. Try again.");
        return;
      }
      toast.success("Your reading room is ready.");
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setFormError("Could not save your profile. Check your connection and try again.");
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      {formError ? (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive-foreground dark:text-[#f08a7e]">
          {formError}
        </div>
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="onboarding-name">What should we call you?</Label>
        <Input
          id="onboarding-name"
          autoComplete="name"
          placeholder="Your name"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.displayName) || undefined}
          aria-describedby={errors.displayName ? "onboarding-name-error" : undefined}
          {...register("displayName")}
        />
        <FieldError id="onboarding-name-error" message={errors.displayName?.message} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="onboarding-goal">Daily reading goal (minutes)</Label>
        <Input
          id="onboarding-goal"
          type="number"
          inputMode="numeric"
          min={5}
          max={600}
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.dailyGoalMinutes) || undefined}
          aria-describedby={errors.dailyGoalMinutes ? "onboarding-goal-error" : "onboarding-goal-hint"}
          {...register("dailyGoalMinutes", { valueAsNumber: true })}
        />
        {errors.dailyGoalMinutes ? (
          <FieldError id="onboarding-goal-error" message={errors.dailyGoalMinutes.message} />
        ) : (
          <FieldHint id="onboarding-goal-hint">You can change this later in Settings. Between 5 and 600 minutes.</FieldHint>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="onboarding-timezone">Timezone</Label>
        <Select value={selectedTimezone} onValueChange={(value) => setValue("timezone", value, { shouldValidate: true })} disabled={isSubmitting}>
          <SelectTrigger id="onboarding-timezone" aria-invalid={Boolean(errors.timezone) || undefined}>
            <SelectValue placeholder="Choose a timezone" />
          </SelectTrigger>
          <SelectContent>
            {timezones.map((zone) => (
              <SelectItem key={zone} value={zone}>
                {zone}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.timezone ? (
          <FieldError message={errors.timezone.message} />
        ) : (
          <FieldHint>Your daily stats and streak follow this timezone.</FieldHint>
        )}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium text-foreground">Reading background</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {READING_THEMES.map((theme) => {
            const active = selectedTheme === theme.value;
            return (
              <button
                key={theme.value}
                type="button"
                onClick={() => setValue("readingTheme", theme.value, { shouldValidate: true })}
                aria-pressed={active}
                disabled={isSubmitting}
                className={[
                  "flex items-start gap-3 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50",
                  active ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-accent",
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 size-6 shrink-0 rounded-full border border-black/15 shadow-inner"
                  style={{ backgroundColor: theme.swatch }}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{theme.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{theme.description}</span>
                </span>
              </button>
            );
          })}
        </div>
        <FieldError message={errors.readingTheme?.message} />
      </fieldset>

      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        {isSubmitting ? "Preparing your library…" : "Enter my library"}
        {!isSubmitting ? <ArrowRight aria-hidden="true" /> : null}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Clock3 className="size-3.5" aria-hidden="true" />
        Takes less than a minute. You can adjust everything later.
      </p>
    </form>
  );
}
