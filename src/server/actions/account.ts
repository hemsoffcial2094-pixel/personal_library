"use server";

import { deleteAccountSchema, type DeleteAccountValues } from "@/lib/validation/settings";
import type { ActionResult } from "@/types";
import {
  configError,
  getActionContext,
  sessionExpired,
  validationFailure,
} from "@/server/actions/helpers";
import { isAdminConfigured } from "@/server/config";
import { reportServerError } from "@/server/logger";
import { createAdminClient } from "@/server/supabase/admin";
import { createClient } from "@/server/supabase/server";
import { BOOKS_BUCKET, COVERS_BUCKET, LEGACY_BOOKS_BUCKET } from "@/lib/storage";
import { isMissingBucketError } from "@/server/storage/access";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/audit";

async function listUserObjects(
  admin: ReturnType<typeof createAdminClient>,
  bucket: string,
  userId: string,
): Promise<{ ok: true; paths: string[]; missingBucket?: boolean } | { ok: false }> {
  const paths: string[] = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 20000; offset += pageSize) {
    const { data: files, error } = await admin.storage
      .from(bucket)
      .list(userId, { limit: pageSize, offset, sortBy: { column: "name", order: "asc" } });
    if (error) {
      if (isMissingBucketError(error)) return { ok: true, paths: [], missingBucket: true };
      reportServerError("account.delete.listStorage", error);
      return { ok: false };
    }
    const batch = (files ?? []).filter((file) => Boolean(file.name) && Boolean(file.id));
    for (const file of batch) paths.push(`${userId}/${file.name}`);
    if ((files ?? []).length < pageSize) break;
  }
  return { ok: true, paths };
}

/**
 * Permanently delete the signed-in account.
 * Requires the current password and typed email confirmation. Removes private
 * Storage objects from both buckets, then deletes the auth user. Foreign-key
 * cascades remove every owned row. A minimal audit event with no personal data
 * is written after deletion.
 */
export async function deleteAccountAction(values: DeleteAccountValues): Promise<ActionResult> {
  const parsed = deleteAccountSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  const ctx = await getActionContext();
  if (!ctx) return sessionExpired();
  if (!ctx.user.email) {
    return { ok: false, error: "Your account has no email address to confirm." };
  }
  if (!isAdminConfigured()) return configError();

  const rate = await consumeRateLimits(ctx.supabase, [
    { action: "account.delete", identifier: ctx.user.id, limit: 5, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) {
    await logSecurityEvent(ctx.supabase, {
      action: "auth.rate_limited",
      resourceType: "account",
      metadata: { flow: "account_delete" },
    });
    return { ok: false, error: RATE_LIMIT_MESSAGE };
  }

  const accountEmail = ctx.user.email;
  if (parsed.data.email.trim().toLowerCase() !== accountEmail.toLowerCase()) {
    return {
      ok: false,
      error: "Enter the email address of the account you are signed in to.",
      fieldErrors: { email: ["This does not match your account email."] },
    };
  }

  try {
    // Re-authenticate before a destructive, irreversible operation.
    const { data: authData, error: authError } = await ctx.supabase.auth.signInWithPassword({
      email: accountEmail,
      password: parsed.data.password,
    });
    if (authError || authData.user?.id !== ctx.user.id) {
      return {
        ok: false,
        error: "Your password is incorrect.",
        fieldErrors: { password: ["Your password is incorrect."] },
      };
    }

    const admin = createAdminClient();

    // Remove every object in the user's private folders. If any removal fails,
    // stop before deleting the auth user so a retry can finish safely.
    for (const bucket of [BOOKS_BUCKET, COVERS_BUCKET, LEGACY_BOOKS_BUCKET]) {
      const listed = await listUserObjects(admin, bucket, ctx.user.id);
      if (!listed.ok) {
        return { ok: false, error: "Could not remove your stored files. Your account was not deleted." };
      }
      if (listed.paths.length > 0) {
        const { error: removeError } = await admin.storage.from(bucket).remove(listed.paths);
        if (removeError) {
          reportServerError("account.delete.removeStorage", removeError);
          return { ok: false, error: "Could not remove your stored files. Your account was not deleted." };
        }
      }
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(ctx.user.id);
    if (deleteError) {
      reportServerError("account.delete.authUser", deleteError);
      return { ok: false, error: "Could not delete your account. Nothing else was changed. Try again." };
    }

    // Minimal, non-identifying deletion event. Stored with a null user id so it
    // survives the cascade and retains no personal information.
    try {
      const anonClient = await createClient();
      await logSecurityEvent(anonClient, {
        action: "account.deleted",
        resourceType: "account",
        metadata: { reason: "user_requested" },
      });
    } catch (auditError) {
      reportServerError("account.delete.audit", auditError);
    }

    try {
      await ctx.supabase.auth.signOut();
    } catch {
      // The auth user no longer exists; local cookies are cleared by the client redirect.
    }

    return { ok: true };
  } catch (error) {
    reportServerError("account.delete", error);
    return { ok: false, error: "Could not delete your account. Try again." };
  }
}
