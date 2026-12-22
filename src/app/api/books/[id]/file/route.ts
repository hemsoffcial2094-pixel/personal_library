import { uuidSchema } from "@/lib/validation/books";
import { getActionContext, sessionExpired } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { getBookFileLink } from "@/server/reader/queries";
import { apiError, apiOk, getRequestId } from "@/server/http";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent } from "@/server/security/audit";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getActionContext();
  if (!ctx) {
    return apiError(request, 401, "unauthenticated", sessionExpired().error ?? "Sign in again and retry.");
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return apiError(request, 400, "invalid_id", "Invalid book id.");
  }

  const rate = await consumeRateLimits(ctx.supabase, [
    { action: "book.file_link", identifier: ctx.user.id, limit: 240, windowSeconds: 60 },
  ]);
  if (!rate.allowed) {
    return apiError(request, 429, "rate_limited", RATE_LIMIT_MESSAGE);
  }

  try {
    const link = await getBookFileLink(ctx.supabase, ctx.user.id, parsedId.data);
    if (!link) {
      // Record object-level authorization failures for the signed-in caller.
      await logAuditEvent(ctx.supabase, {
        action: "permission.denied",
        resourceType: "book",
        resourceId: parsedId.data,
      });
      return apiError(request, 404, "not_found", "Book not found.");
    }
    return apiOk(request, link);
  } catch (error) {
    reportServerError("api.bookFile", error, getRequestId(request));
    return apiError(request, 500, "server_error", "Could not create a secure link for this PDF.");
  }
}
