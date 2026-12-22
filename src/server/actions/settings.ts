"use server";

import { revalidatePath } from "next/cache";
import {
  passwordUpdateSchema,
  profileSettingsSchema,
  readingGoalFormSchema,
  type PasswordUpdateValues,
  type ProfileSettingsValues,
  type ReadingGoalFormValues,
} from "@/lib/validation/settings";
import type { ActionResult } from "@/types";
import { failure, getActionContext, sessionExpired, validationFailure } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent } from "@/server/security/audit";

export async function updateProfileSettingsAction(values: ProfileSettingsValues): Promise<ActionResult> {
  const parsed = profileSettingsSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data, error } = await ctx.supabase
      .from("profiles")
      .update({
        display_name: parsed.data.displayName,
        daily_goal_minutes: parsed.data.dailyGoalMinutes,
        reading_theme: parsed.data.readingTheme,
        timezone: parsed.data.timezone,
      })
      .eq("id", ctx.user.id)
      .select("id")
      .maybeSingle();
    if (error) return failure("settings.profile", error, "Could not save your settings. Try again.");
    if (!data) return { ok: false, error: "Your profile could not be found." };

    const { error: auditError } = await ctx.supabase.rpc("log_audit", {
      p_action: "profile.updated",
      p_resource_type: "profile",
      p_resource_id: ctx.user.id,
      p_metadata: {},
    });
    if (auditError) reportServerError("settings.profile.audit", auditError);

    revalidatePath("/", "layout");
    revalidatePath("/settings");
    revalidatePath("/statistics");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return failure("settings.profile", error, "Could not save your settings. Try again.");
  }
}

export async function updatePasswordAction(values: PasswordUpdateValues): Promise<ActionResult> {
  const parsed = passwordUpdateSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  const rate = await consumeRateLimits(ctx.supabase, [
    { action: "account.password_update", identifier: ctx.user.id, limit: 5, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) return { ok: false, error: RATE_LIMIT_MESSAGE };

  try {
    const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      const message = error.message.toLowerCase();
      if (message.includes("should be different") || message.includes("same password")) {
        return { ok: false, error: "Choose a password that is different from your current password." };
      }
      if (message.includes("weak") || message.includes("password")) {
        return { ok: false, error: "That password was not accepted. Use at least 8 characters with a letter and a number." };
      }
      return failure("settings.password", error, "Could not update your password. Try again.");
    }

    await logAuditEvent(ctx.supabase, {
      action: "account.password_changed",
      resourceType: "account",
      resourceId: ctx.user.id,
    });

    return { ok: true };
  } catch (error) {
    return failure("settings.password", error, "Could not update your password. Try again.");
  }
}

export async function setReadingGoalAction(values: ReadingGoalFormValues): Promise<ActionResult> {
  const parsed = readingGoalFormSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();

  try {
    const { data: existing, error: lookupError } = await ctx.supabase
      .from("reading_goals")
      .select("id")
      .eq("user_id", ctx.user.id)
      .eq("goal_type", parsed.data.goalType)
      .eq("is_active", true)
      .maybeSingle();
    if (lookupError) return failure("settings.goal.lookup", lookupError, "Could not save your reading goal. Try again.");

    let error: { message: string; code?: string } | null = null;
    if (existing?.id) {
      const result = await ctx.supabase
        .from("reading_goals")
        .update({ target_value: parsed.data.targetValue })
        .eq("id", existing.id)
        .eq("user_id", ctx.user.id);
      error = result.error;
    } else {
      const result = await ctx.supabase.from("reading_goals").insert({
        user_id: ctx.user.id,
        goal_type: parsed.data.goalType,
        target_value: parsed.data.targetValue,
        is_active: true,
      });
      error = result.error;
    }

    if (error) return failure("settings.goal", error, "Could not save your reading goal. Try again.");

    revalidatePath("/statistics");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return failure("settings.goal", error, "Could not save your reading goal. Try again.");
  }
}
