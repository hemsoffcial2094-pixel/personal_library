"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download, KeyRound, Target, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { READING_THEMES, TIMEZONE_FALLBACKS } from "@/lib/constants";
import {
  deleteAccountSchema,
  passwordUpdateSchema,
  profileSettingsSchema,
  readingGoalFormSchema,
  type DeleteAccountValues,
  type PasswordUpdateValues,
  type ProfileSettingsValues,
  type ReadingGoalFormValues,
} from "@/lib/validation/settings";
import {
  updatePasswordAction,
  updateProfileSettingsAction,
  setReadingGoalAction,
} from "@/server/actions/settings";
import { deleteAccountAction } from "@/server/actions/account";
import type { Profile, ReadingGoal } from "@/types";

function formatServerError(result: { error?: string; fieldErrors?: Record<string, string[]> }): string {
  return result.error ?? "Something went wrong. Try again.";
}

export function ProfileSettingsForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [timezones, setTimezones] = useState<string[]>([...TIMEZONE_FALLBACKS]);

  useEffect(() => {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (zone) setTimezones((current) => (current.includes(zone) ? current : [...current, zone].sort((a, b) => a.localeCompare(b))));
    } catch {
      // Keep the fallback list.
    }
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProfileSettingsValues>({
    resolver: zodResolver(profileSettingsSchema),
    defaultValues: {
      displayName: profile.display_name,
      dailyGoalMinutes: profile.daily_goal_minutes,
      readingTheme: profile.reading_theme,
      timezone: profile.timezone,
    },
  });

  const watchedTheme = watch("readingTheme");
  const watchedTimezone = watch("timezone");

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await updateProfileSettingsAction(values);
      if (!result.ok) {
        setFormError(formatServerError(result));
        return;
      }
      toast.success("Settings saved.");
      router.refresh();
    } catch {
      setFormError("Could not save your settings. Check your connection and try again.");
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <UserRound className="size-5 text-primary" aria-hidden="true" />
          Profile and reading
        </CardTitle>
        <CardDescription>Your name, daily goal, timezone and the background used by the reader.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          {formError ? (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive-foreground dark:text-[#f08a7e]">
              {formError}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="settings-name">Display name</Label>
              <Input
                id="settings-name"
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.displayName) || undefined}
                aria-describedby={errors.displayName ? "settings-name-error" : undefined}
                {...register("displayName")}
              />
              <FieldError id="settings-name-error" message={errors.displayName?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="settings-goal">Daily reading goal (minutes)</Label>
              <Input
                id="settings-goal"
                type="number"
                inputMode="numeric"
                min={5}
                max={600}
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.dailyGoalMinutes) || undefined}
                aria-describedby={errors.dailyGoalMinutes ? "settings-goal-error" : undefined}
                {...register("dailyGoalMinutes", { valueAsNumber: true })}
              />
              <FieldError id="settings-goal-error" message={errors.dailyGoalMinutes?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="settings-timezone">Timezone</Label>
              <Select value={watchedTimezone} onValueChange={(value) => setValue("timezone", value, { shouldValidate: true })} disabled={isSubmitting}>
                <SelectTrigger
                  id="settings-timezone"
                  aria-invalid={Boolean(errors.timezone) || undefined}
                  aria-describedby={errors.timezone ? "settings-timezone-error" : undefined}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timezones.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError id="settings-timezone-error" message={errors.timezone?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="settings-theme">Reading background</Label>
              <Select
                value={watchedTheme}
                onValueChange={(value) => setValue("readingTheme", value as ProfileSettingsValues["readingTheme"], { shouldValidate: true })}
                disabled={isSubmitting}
              >
                <SelectTrigger
                  id="settings-theme"
                  aria-invalid={Boolean(errors.readingTheme) || undefined}
                  aria-describedby={errors.readingTheme ? "settings-theme-error" : undefined}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {READING_THEMES.map((theme) => (
                    <SelectItem key={theme.value} value={theme.value}>
                      {theme.label} — {theme.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError id="settings-theme-error" message={errors.readingTheme?.message} />
            </div>
          </div>
          <div>
            <Button type="submit" loading={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function PasswordSettingsForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordUpdateValues>({
    resolver: zodResolver(passwordUpdateSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await updatePasswordAction(values);
      if (!result.ok) {
        setFormError(formatServerError(result));
        return;
      }
      toast.success("Password updated.");
      reset();
    } catch {
      setFormError("Could not update your password. Check your connection and try again.");
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <KeyRound className="size-5 text-primary" aria-hidden="true" />
          Password
        </CardTitle>
        <CardDescription>Use at least 8 characters with a letter and a number.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          {formError ? (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive-foreground dark:text-[#f08a7e]">
              {formError}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="settings-password">New password</Label>
              <Input
                id="settings-password"
                type="password"
                autoComplete="new-password"
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.password) || undefined}
                aria-describedby={errors.password ? "settings-password-error" : undefined}
                {...register("password")}
              />
              <FieldError id="settings-password-error" message={errors.password?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="settings-confirm">Confirm new password</Label>
              <Input
                id="settings-confirm"
                type="password"
                autoComplete="new-password"
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.confirmPassword) || undefined}
                aria-describedby={errors.confirmPassword ? "settings-confirm-error" : undefined}
                {...register("confirmPassword")}
              />
              <FieldError id="settings-confirm-error" message={errors.confirmPassword?.message} />
            </div>
          </div>
          <div>
            <Button type="submit" variant="outline" loading={isSubmitting}>
              {isSubmitting ? "Updating…" : "Update password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function GoalForm({
  goalType,
  title,
  description,
  unitLabel,
  existing,
}: {
  goalType: "daily_pages" | "weekly_minutes";
  title: string;
  description: string;
  unitLabel: string;
  existing?: ReadingGoal;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ReadingGoalFormValues>({
    resolver: zodResolver(readingGoalFormSchema),
    defaultValues: { goalType, targetValue: existing?.target_value ?? (goalType === "daily_pages" ? 20 : 150) },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await setReadingGoalAction(values);
      if (!result.ok) {
        setFormError(formatServerError(result));
        return;
      }
      toast.success("Reading goal saved.");
      router.refresh();
    } catch {
      setFormError("Could not save this goal. Check your connection and try again.");
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-lg border border-border bg-background/50 p-4" noValidate>
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-2">
          <Label htmlFor={`goal-${goalType}`} className="sr-only">
            {title} target
          </Label>
          <Input
            id={`goal-${goalType}`}
            type="number"
            inputMode="numeric"
            min={1}
            className="w-28"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.targetValue) || undefined}
            aria-describedby={errors.targetValue || formError ? `goal-${goalType}-error` : undefined}
            {...register("targetValue", { valueAsNumber: true })}
          />
        </div>
        <span className="pb-2.5 text-xs text-muted-foreground">{unitLabel}</span>
        <Button type="submit" variant="outline" size="sm" loading={isSubmitting}>
          {isSubmitting ? "Saving…" : existing ? "Update" : "Set goal"}
        </Button>
      </div>
      <FieldError id={`goal-${goalType}-error`} message={errors.targetValue?.message ?? formError ?? undefined} />
    </form>
  );
}

export function ReadingGoalsPanel({ goals }: { goals: ReadingGoal[] }) {
  const dailyPages = goals.find((goal) => goal.goal_type === "daily_pages");
  const weeklyMinutes = goals.find((goal) => goal.goal_type === "weekly_minutes");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Target className="size-5 text-primary" aria-hidden="true" />
          Reading goals
        </CardTitle>
        <CardDescription>Optional extra goals shown on your dashboard and statistics pages.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <GoalForm
          goalType="daily_pages"
          title="Daily pages goal"
          description="Pages to read each day, counted from saved reading sessions."
          unitLabel="pages per day"
          existing={dailyPages}
        />
        <GoalForm
          goalType="weekly_minutes"
          title="Weekly reading time goal"
          description="Minutes to read in a rolling 7-day window."
          unitLabel="minutes per week"
          existing={weeklyMinutes}
        />
      </CardContent>
    </Card>
  );
}

export function ExportPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Download className="size-5 text-primary" aria-hidden="true" />
          Backup and export
        </CardTitle>
        <CardDescription>
          Download a JSON backup with your profile, books, collections, progress, bookmarks, highlights, annotations, notebooks, notes,
          sessions, goals and audit log. It includes short-lived links to your PDFs and covers.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <a href="/api/export" download>
            <Download aria-hidden="true" />
            Download full backup (JSON)
          </a>
        </Button>
        <p className="text-xs text-muted-foreground">Each notebook can be exported as Markdown from the Notes workspace.</p>
      </CardContent>
    </Card>
  );
}

export function DangerZonePanel({ email, adminConfigured }: { email: string; adminConfigured: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { email: "", confirmation: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    if (deleting) return;
    setFormError(null);
    setDeleting(true);
    try {
      const result = await deleteAccountAction({ email, confirmation: values.confirmation, password: values.password });
      if (!result.ok) {
        const fieldErrors = result.fieldErrors ?? {};
        if (fieldErrors.confirmation?.[0]) setError("confirmation", { message: fieldErrors.confirmation[0] });
        if (fieldErrors.password?.[0]) setError("password", { message: fieldErrors.password[0] });
        setFormError(result.error ?? "Could not delete your account. Try again.");
        return;
      }
      router.replace("/login?deleted=1");
      router.refresh();
    } catch {
      setFormError("Could not delete your account. Check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  });

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Trash2 className="size-5 text-destructive-foreground dark:text-[#f08a7e]" aria-hidden="true" />
          Delete account
        </CardTitle>
        <CardDescription>
          Permanently remove your account, your PDF files and covers from private storage, and every book, note, highlight, session and
          goal. This cannot be undone.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {!adminConfigured ? (
          <p className="rounded-lg border border-primary/20 bg-primary/5 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
            Account deletion needs the server-only <code className="text-foreground">SUPABASE_SECRET_KEY</code> environment variable. Until
            it is set, the delete button stays disabled. You can still export your data at any time.
          </p>
        ) : null}
        <div>
          <Button
            variant="destructive"
            size="sm"
            disabled={!adminConfigured}
            onClick={() => {
              reset();
              setFormError(null);
              setOpen(true);
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete my account
          </Button>
        </div>
      </CardContent>

      <Dialog open={open} onOpenChange={(next) => (!deleting ? setOpen(next) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account permanently</DialogTitle>
            <DialogDescription>
              This removes your account for <span className="font-medium text-foreground">{email}</span>, deletes your files from storage
              and erases all library data. There is no recovery.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            {formError ? (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive-foreground dark:text-[#f08a7e]">
                {formError}
              </div>
            ) : null}
            <div className="grid gap-2">
              <Label htmlFor="delete-confirmation">Type your email address to confirm</Label>
              <Input
                id="delete-confirmation"
                autoComplete="off"
                placeholder={email}
                disabled={deleting}
                aria-invalid={Boolean(errors.confirmation) || undefined}
                aria-describedby={errors.confirmation ? "delete-confirmation-error" : undefined}
                {...register("confirmation")}
              />
              <FieldError id="delete-confirmation-error" message={errors.confirmation?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="delete-password">Your current password</Label>
              <Input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                disabled={deleting}
                aria-invalid={Boolean(errors.password) || undefined}
                aria-describedby={errors.password ? "delete-password-error" : undefined}
                {...register("password")}
              />
              <FieldError id="delete-password-error" message={errors.password?.message} />
              <FieldHint>We check your password again before deleting anything.</FieldHint>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={deleting}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" loading={deleting}>
                {deleting ? "Deleting…" : "Delete account forever"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
