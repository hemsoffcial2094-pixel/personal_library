"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Eye, EyeOff, MailCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";
import { registerSchema, type RegisterValues } from "@/lib/validation/auth";
import { registerAction, resendVerificationAction } from "@/server/actions/auth";

export function RegisterForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: "", email: "", password: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const email = values.email.trim();
      const result = await registerAction(values);
      if (!result.ok || !result.data) {
        setFormError(result.error ?? "Could not create your account. Try again.");
        return;
      }
      if (!result.data.needsEmailConfirmation) {
        toast.success("Your account is ready.");
        router.replace("/onboarding");
        router.refresh();
        return;
      }
      setPendingEmail(email);
    } catch {
      setFormError("Could not reach the authentication service. Check your connection and try again.");
    }
  });

  async function handleResend() {
    if (!pendingEmail || resending) return;
    setResending(true);
    setResent(false);
    try {
      const result = await resendVerificationAction(pendingEmail);
      if (!result.ok) {
        toast.error("Could not resend the email", { description: result.error });
        return;
      }
      setResent(true);
      toast.success("If that address needs a confirmation link, we sent one.");
    } catch {
      toast.error("Could not resend the email", { description: "Check your connection and try again." });
    } finally {
      setResending(false);
    }
  }

  if (pendingEmail) {
    return (
      <div>
        <span className="mb-5 grid size-12 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
          <MailCheck className="size-5" aria-hidden="true" />
        </span>
        <p className="eyebrow mb-3">One more step</p>
        <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
          Check your inbox
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          We sent a confirmation link to{" "}
          <span className="font-medium text-foreground">{pendingEmail}</span>. Open the link to verify your email
          and finish setting up your library.
        </p>
        <div className="mt-6 rounded-lg border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
          <p className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            The link opens this site and signs you in. If you do not see the email in a few minutes, check your spam
            folder.
          </p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Button variant="outline" onClick={() => void handleResend()} loading={resending}>
            {resending ? "Sending…" : resent ? "Email sent again" : "Resend email"}
          </Button>
          <Button asChild>
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="eyebrow mb-3">Create your library</p>
      <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        A quiet place for what you read
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Your books, highlights and notes stay private to your account.
      </p>

      <form onSubmit={onSubmit} className="mt-8 grid gap-5" noValidate>
        {formError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm leading-relaxed text-destructive-foreground dark:text-[#f5a197]"
          >
            {formError}
          </div>
        ) : null}

        <div className="grid gap-2">
          <Label htmlFor="register-name">Your name</Label>
          <Input
            id="register-name"
            autoComplete="name"
            placeholder="How should we greet you?"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.displayName) || undefined}
            {...register("displayName")}
          />
          <FieldError message={errors.displayName?.message} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="register-email">Email address</Label>
          <Input
            id="register-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.email) || undefined}
            {...register("email")}
          />
          <FieldError message={errors.email?.message} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="register-password">Password</Label>
          <div className="relative">
            <Input
              id="register-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              disabled={isSubmitting}
              className="pr-11"
              aria-invalid={Boolean(errors.password) || undefined}
              aria-describedby="register-password-hint"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
          <FieldHint id="register-password-hint">At least 8 characters, with a letter and a number.</FieldHint>
          <FieldError message={errors.password?.message} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="register-confirm">Confirm password</Label>
          <Input
            id="register-confirm"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Type it once more"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.confirmPassword) || undefined}
            {...register("confirmPassword")}
          />
          <FieldError message={errors.confirmPassword?.message} />
        </div>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? "Creating your library…" : "Create account"}
          {!isSubmitting ? <UserPlus aria-hidden="true" /> : null}
        </Button>

        <p className="text-xs leading-relaxed text-muted-foreground">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="text-primary underline-offset-4 hover:underline">
            Terms of Service
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
