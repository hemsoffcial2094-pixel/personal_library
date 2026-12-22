import { progressSchema } from "@/lib/validation/reader";
import { uuidSchema } from "@/lib/validation/books";
import { getActionContext, sessionExpired } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { apiError, apiOk, getRequestId, readJsonBody, rejectUnsafeOrigin } from "@/server/http";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const unsafe = rejectUnsafeOrigin(request);
  if (unsafe) return unsafe;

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
    { action: "book.progress", identifier: ctx.user.id, limit: 120, windowSeconds: 300 },
  ]);
  if (!rate.allowed) {
    return apiError(request, 429, "rate_limited", RATE_LIMIT_MESSAGE);
  }

  const body = await readJsonBody(request, 4096);
  if (!body.ok) {
    return apiError(request, body.status, body.code, body.message);
  }

  const parsed = progressSchema.safeParse(body.data);
  if (!parsed.success || parsed.data.bookId !== parsedId.data) {
    return apiError(
      request,
      400,
      "invalid_request",
      parsed.success ? "Book id mismatch." : "Invalid reading progress.",
    );
  }

  try {
    const { error } = await ctx.supabase.rpc("record_reading_heartbeat", {
      p_book_id: parsed.data.bookId,
      p_page: parsed.data.page,
      p_total_pages: parsed.data.totalPages,
      p_seconds: parsed.data.seconds,
      p_position: parsed.data.position,
    });

    if (error) {
      if (error.code === "P0002") {
        return apiError(request, 404, "not_found", "Book not found.");
      }
      reportServerError("api.progress", error, getRequestId(request));
      return apiError(request, 500, "server_error", "Could not save reading progress.");
    }

    return apiOk(request, { saved: true });
  } catch (error) {
    reportServerError("api.progress", error, getRequestId(request));
    return apiError(request, 500, "server_error", "Could not save reading progress.");
  }
}
