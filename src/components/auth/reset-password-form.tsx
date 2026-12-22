"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";
import { resetPasswordSchema, type ResetPasswordValues } from "@/lib/validation/auth";
import { updatePasswordAction } from "@/server/actions/settings";

export function ResetPasswordForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await updatePasswordAction(values);
      if (!result.ok) {
        setFormError(result.error ?? "Could not update your password. Request a new reset link and try again.");
        return;
      }
      toast.success("Password updated. You are signed in.");
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setFormError("Could not update your password. Check your connection and try again.");
    }
  });

  return (
    <div>
      <span className="mb-5 grid size-12 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
        <ShieldCheck className="size-5" aria-hidden="true" />
      </span>
      <p className="eyebrow mb-3">Account recovery</p>
      <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        Choose a new password
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Use at least 8 characters, including a letter and a number.
      </p>

      <form onSubmit={onSubmit} className="mt-8 grid gap-5" noValidate>
        {formError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm leading-relaxed text-destructive-foreground dark:text-[#f5a197]"
          >
            {formError}{" "}
            <Link href="/forgot-password" className="font-medium underline underline-offset-4">
              Request a new link
            </Link>
          </div>
        ) : null}

        <div className="grid gap-2">
          <Label htmlFor="reset-password">New password</Label>
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.password) || undefined}
            aria-describedby="reset-password-hint"
            {...register("password")}
          />
          <FieldHint id="reset-password-hint">At least 8 characters, with a letter and a number.</FieldHint>
          <FieldError message={errors.password?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="reset-confirm">Confirm new password</Label>
          <Input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.confirmPassword) || undefined}
            {...register("confirmPassword")}
          />
          <FieldError message={errors.confirmPassword?.message} />
        </div>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? "Updating password…" : "Update password"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
