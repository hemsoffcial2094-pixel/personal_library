import { NextResponse } from "next/server";
import { getActionContext, sessionExpired } from "@/server/actions/helpers";
import { getProfileById } from "@/server/auth/guards";
import { reportServerError } from "@/server/logger";
import { buildUserExport } from "@/server/account/export";
import { apiError, getRequestId } from "@/server/http";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent } from "@/server/security/audit";

export async function GET(request: Request) {
  const ctx = await getActionContext();
  if (!ctx) {
    return apiError(request, 401, "unauthenticated", sessionExpired().error ?? "Sign in again and retry.");
  }

  const rate = await consumeRateLimits(ctx.supabase, [
    { action: "account.export", identifier: ctx.user.id, limit: 10, windowSeconds: 600 },
  ]);
  if (!rate.allowed) {
    return apiError(request, 429, "rate_limited", RATE_LIMIT_MESSAGE);
  }

  try {
    const profile = await getProfileById(ctx.supabase, ctx.user.id);
    if (!profile) {
      return apiError(request, 404, "not_found", "Profile not found.");
    }

    const data = await buildUserExport(ctx.supabase, ctx.user.id, profile);
    await logAuditEvent(ctx.supabase, {
      action: "account.exported",
      resourceType: "account",
      resourceId: ctx.user.id,
    });
    const filename = `library-backup-${new Date().toISOString().slice(0, 10)}.json`;

    return new NextResponse(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    reportServerError("api.export", error, getRequestId(request));
    return apiError(request, 500, "server_error", "Could not prepare your backup. Try again.");
  }
}
