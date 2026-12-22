"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { signInAction } from "@/server/actions/auth";

export function LoginForm({ nextPath, initialError }: { nextPath: string; initialError?: string | null }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(initialError ?? null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await signInAction(values, nextPath);
      if (!result.ok || !result.data) {
        setFormError(result.error ?? "The email or password is incorrect.");
        return;
      }
      toast.success("Welcome back.");
      router.replace(result.data.redirectTo);
      router.refresh();
    } catch {
      setFormError("Could not reach the authentication service. Check your connection and try again.");
    }
  });

  return (
    <div>
      <p className="eyebrow mb-3">Welcome back</p>
      <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        Return to your library
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Sign in to continue reading where you stopped.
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
          <Label htmlFor="login-email">Email address</Label>
          <Input
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            {...register("email")}
          />
          <FieldError id="login-email-error" message={errors.email?.message} />
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="login-password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Your password"
              disabled={isSubmitting}
              className="pr-11"
              aria-invalid={Boolean(errors.password) || undefined}
              aria-describedby={errors.password ? "login-password-error" : undefined}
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
          <FieldError id="login-password-error" message={errors.password?.message} />
        </div>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
          {!isSubmitting ? <LogIn aria-hidden="true" /> : null}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        New to LIBRARY?{" "}
        <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">
          Create your library
        </Link>
      </p>
    </div>
  );
}
