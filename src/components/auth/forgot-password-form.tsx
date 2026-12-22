"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, KeyRound, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/validation/auth";
import { requestPasswordResetAction } from "@/server/actions/auth";

export function ForgotPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const email = values.email.trim();
      const result = await requestPasswordResetAction({ email });
      if (!result.ok) {
        setFormError(result.error ?? "Could not send the reset link. Try again.");
        return;
      }
      setSentTo(email);
    } catch {
      setFormError("Could not reach the authentication service. Check your connection and try again.");
    }
  });

  if (sentTo) {
    return (
      <div>
        <span className="mb-5 grid size-12 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
          <MailCheck className="size-5" aria-hidden="true" />
        </span>
        <p className="eyebrow mb-3">Check your inbox</p>
        <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
          Reset link sent
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          If an account exists for <span className="font-medium text-foreground">{sentTo}</span>, a password reset
          link is on its way. Open it on this device to choose a new password.
        </p>
        <Button asChild variant="outline" className="mt-6 w-full">
          <Link href="/login">
            <ArrowLeft aria-hidden="true" />
            Back to sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <span className="mb-5 grid size-12 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
        <KeyRound className="size-5" aria-hidden="true" />
      </span>
      <p className="eyebrow mb-3">Password help</p>
      <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        Forgot your password?
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Enter your email address and we will send you a secure link to choose a new one.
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
          <Label htmlFor="forgot-email">Email address</Label>
          <Input
            id="forgot-email"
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
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? "Sending the link…" : "Send reset link"}
        </Button>
      </form>

      <Link
        href="/login"
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to sign in
      </Link>
    </div>
  );
}
