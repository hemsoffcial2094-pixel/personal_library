"use server";

import { revalidatePath } from "next/cache";
import { onboardingSchema, type OnboardingValues } from "@/lib/validation/settings";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  type ForgotPasswordValues,
  type LoginValues,
  type RegisterValues,
} from "@/lib/validation/auth";
import type { ActionResult } from "@/types";
import { failure, getActionContext, sessionExpired, validationFailure } from "@/server/actions/helpers";
import { createClient } from "@/server/supabase/server";
import { getSiteUrl } from "@/server/config";
import { authErrorMessage } from "@/lib/auth-errors";
import { hashForAudit } from "@/lib/security";
import { sanitizeRedirectPath } from "@/lib/utils";
import { reportServerError } from "@/server/logger";
import { consumeRateLimits, currentClientIp, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent, logSecurityEvent } from "@/server/security/audit";

export async function signInAction(values: LoginValues, nextPath?: string): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const ip = await currentClientIp();
  const email = parsed.data.email.trim().toLowerCase();

  const rate = await consumeRateLimits(supabase, [
    { action: "auth.login.email", identifier: email, limit: 5, windowSeconds: 900 },
    { action: "auth.login.ip", identifier: ip, limit: 20, windowSeconds: 900 },
  ]);
  if (!rate.allowed) {
    await logSecurityEvent(supabase, {
      action: "auth.rate_limited",
      resourceType: "auth",
      metadata: { flow: "login", email_hash: hashForAudit(email), ip_hash: hashForAudit(ip) },
    });
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });
    if (error || !data.user) {
      await logSecurityEvent(supabase, {
        action: "auth.login_failed",
        resourceType: "auth",
        metadata: { email_hash: hashForAudit(email), ip_hash: hashForAudit(ip) },
      });
      return { ok: false, error: authErrorMessage(error?.message) };
    }

    await logAuditEvent(supabase, {
      action: "auth.login_succeeded",
      resourceType: "account",
      resourceId: data.user.id,
      metadata: { ip_hash: hashForAudit(ip) },
    });
    return { ok: true, data: { redirectTo: sanitizeRedirectPath(nextPath, "/dashboard") } };
  } catch (error) {
    reportServerError("auth.signIn", error);
    return { ok: false, error: "Could not reach the authentication service. Check your connection and try again." };
  }
}

export async function registerAction(values: RegisterValues): Promise<ActionResult<{ needsEmailConfirmation: boolean }>> {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const ip = await currentClientIp();
  const email = parsed.data.email.trim().toLowerCase();

  const rate = await consumeRateLimits(supabase, [
    { action: "auth.register.email", identifier: email, limit: 3, windowSeconds: 3600 },
    { action: "auth.register.ip", identifier: ip, limit: 5, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) {
    await logSecurityEvent(supabase, {
      action: "auth.rate_limited",
      resourceType: "auth",
      metadata: { flow: "register", ip_hash: hashForAudit(ip) },
    });
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password: parsed.data.password,
      options: {
        data: { display_name: parsed.data.displayName.trim() },
        emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/onboarding`,
      },
    });

    if (error) {
      const message = error.message.toLowerCase();
      // Do not reveal whether an email is already registered.
      if (message.includes("already registered") || message.includes("already exists")) {
        return { ok: true, data: { needsEmailConfirmation: true } };
      }
      return { ok: false, error: authErrorMessage(error.message) };
    }

    await logSecurityEvent(supabase, {
      action: "auth.registered",
      resourceType: "auth",
      metadata: { email_hash: hashForAudit(email), ip_hash: hashForAudit(ip) },
    });

    return { ok: true, data: { needsEmailConfirmation: !data.session } };
  } catch (error) {
    reportServerError("auth.register", error);
    return { ok: false, error: "Could not reach the authentication service. Check your connection and try again." };
  }
}

export async function resendVerificationAction(emailInput: string): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email: emailInput });
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const ip = await currentClientIp();
  const email = parsed.data.email.trim().toLowerCase();

  const rate = await consumeRateLimits(supabase, [
    { action: "auth.verify.email", identifier: email, limit: 3, windowSeconds: 3600 },
    { action: "auth.verify.ip", identifier: ip, limit: 5, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) {
    await logSecurityEvent(supabase, {
      action: "auth.rate_limited",
      resourceType: "auth",
      metadata: { flow: "resend_verification", ip_hash: hashForAudit(ip) },
    });
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/onboarding` },
    });
    if (error) {
      // Always report success to prevent account enumeration. Log for operators.
      reportServerError("auth.resend", error);
    }
    return { ok: true };
  } catch (error) {
    reportServerError("auth.resend", error);
    return { ok: true };
  }
}

export async function requestPasswordResetAction(values: ForgotPasswordValues): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const ip = await currentClientIp();
  const email = parsed.data.email.trim().toLowerCase();

  const rate = await consumeRateLimits(supabase, [
    { action: "auth.reset.email", identifier: email, limit: 3, windowSeconds: 3600 },
    { action: "auth.reset.ip", identifier: ip, limit: 10, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) {
    await logSecurityEvent(supabase, {
      action: "auth.rate_limited",
      resourceType: "auth",
      metadata: { flow: "password_reset", ip_hash: hashForAudit(ip) },
    });
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getSiteUrl()}/auth/callback?next=/reset-password`,
    });
    if (error) {
      // Do not reveal whether the account exists. Log for operators only.
      reportServerError("auth.reset", error);
    }
    await logSecurityEvent(supabase, {
      action: "auth.password_reset_requested",
      resourceType: "auth",
      metadata: { email_hash: hashForAudit(email), ip_hash: hashForAudit(ip) },
    });
    return { ok: true };
  } catch (error) {
    reportServerError("auth.reset", error);
    return { ok: true };
  }
}

export async function completeOnboardingAction(values: OnboardingValues): Promise<ActionResult> {
  const parsed = onboardingSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { error: profileError } = await ctx.supabase.from("profiles").upsert(
      {
        id: ctx.user.id,
        display_name: parsed.data.displayName,
        daily_goal_minutes: parsed.data.dailyGoalMinutes,
        reading_theme: parsed.data.readingTheme,
        timezone: parsed.data.timezone,
        onboarding_completed: true,
      },
      { onConflict: "id" },
    );
    if (profileError) {
      return failure("auth.onboarding", profileError, "Could not save your profile. Try again.");
    }

    const { data: notebooks, error: notebookError } = await ctx.supabase
      .from("notebooks")
      .select("id")
      .eq("user_id", ctx.user.id)
      .limit(1);
    if (notebookError) {
      return failure("auth.onboarding.notebook", notebookError, "Could not prepare your notebook. Try again.");
    }
    if (!notebooks || notebooks.length === 0) {
      const { error: createError } = await ctx.supabase.from("notebooks").insert({
        user_id: ctx.user.id,
        title: "Research Notebook",
        description: "Ideas, quotations and notes from your reading.",
        kind: "general",
        is_default: true,
      });
      if (createError) {
        return failure("auth.onboarding.notebook.create", createError, "Could not prepare your notebook. Try again.");
      }
    }

    await logAuditEvent(ctx.supabase, {
      action: "onboarding.completed",
      resourceType: "profile",
      resourceId: ctx.user.id,
    });

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure("auth.onboarding", error, "Could not save your profile. Try again.");
  }
}

export async function signOutAction(): Promise<ActionResult> {
  try {
    const ctx = await getActionContext();
    if (ctx) {
      await logAuditEvent(ctx.supabase, { action: "auth.logout", resourceType: "account", resourceId: ctx.user.id });
      await ctx.supabase.auth.signOut();
    }
    return { ok: true };
  } catch (error) {
    return failure("auth.signout", error, "Could not sign out. Try again.");
  }
}
