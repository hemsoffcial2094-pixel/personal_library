import { NextResponse } from "next/server";
import { uploadUrlRequestSchema } from "@/lib/validation/books";
import { getMaxUploadBytes } from "@/server/config";
import { getActionContext, sessionExpired } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { BOOKS_BUCKET, COVERS_BUCKET } from "@/lib/storage";
import { apiError, apiOk, getRequestId, readJsonBody, rejectUnsafeOrigin } from "@/server/http";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import { logAuditEvent } from "@/server/security/audit";

const MAX_BOOKS_PER_LIBRARY = 1000;

export async function POST(request: Request) {
  const unsafe = rejectUnsafeOrigin(request);
  if (unsafe) return unsafe;

  const ctx = await getActionContext();
  if (!ctx) {
    return apiError(request, 401, "unauthenticated", sessionExpired().error ?? "Sign in again and retry.");
  }

  const rate = await consumeRateLimits(ctx.supabase, [
    { action: "book.upload_url", identifier: ctx.user.id, limit: 30, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) {
    await logAuditEvent(ctx.supabase, {
      action: "auth.rate_limited",
      resourceType: "book",
      metadata: { flow: "upload_url" },
    });
    const response = apiError(request, 429, "rate_limited", RATE_LIMIT_MESSAGE);
    if (rate.retryAfterSeconds > 0) response.headers.set("Retry-After", String(rate.retryAfterSeconds));
    return response;
  }

  const body = await readJsonBody(request);
  if (!body.ok) {
    return apiError(request, body.status, body.code, body.message);
  }

  const parsed = uploadUrlRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return apiError(
      request,
      400,
      "invalid_request",
      parsed.error.issues[0]?.message ?? "Check the upload details.",
    );
  }

  const maxBytes = getMaxUploadBytes();
  if (parsed.data.fileSize > maxBytes) {
    return apiError(
      request,
      413,
      "file_too_large",
      `This PDF is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB upload limit.`,
    );
  }

  try {
    const { count, error: countError } = await ctx.supabase
      .from("books")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.user.id);
    if (countError) {
      reportServerError("api.uploadUrl.count", countError, getRequestId(request));
      return apiError(request, 500, "server_error", "Could not prepare your upload. Try again.");
    }
    if ((count ?? 0) >= MAX_BOOKS_PER_LIBRARY) {
      return apiError(
        request,
        403,
        "library_full",
        `Your library has reached its limit of ${MAX_BOOKS_PER_LIBRARY} books. Delete a book before uploading more.`,
      );
    }

    // Randomized object names: server-generated UUIDs inside the user's folder.
    const bookId = crypto.randomUUID();
    const pdfPath = `${ctx.user.id}/${bookId}.pdf`;
    const coverPath = `${ctx.user.id}/${bookId}.cover.jpg`;

    const pdfUpload = await ctx.supabase.storage.from(BOOKS_BUCKET).createSignedUploadUrl(pdfPath, { upsert: false });
    if (pdfUpload.error || !pdfUpload.data) {
      reportServerError("api.uploadUrl.pdf", pdfUpload.error, getRequestId(request));
      return apiError(
        request,
        500,
        "server_error",
        "Could not create a secure upload link. Check that the private library-books bucket and its policies exist.",
      );
    }

    let coverUpload: { path: string; token: string } | null = null;
    if (parsed.data.includeCover) {
      const result = await ctx.supabase.storage
        .from(COVERS_BUCKET)
        .createSignedUploadUrl(coverPath, { upsert: false });
      if (result.error || !result.data) {
        reportServerError("api.uploadUrl.cover", result.error, getRequestId(request));
        return apiError(request, 500, "server_error", "Could not prepare the cover upload. Try again.");
      }
      coverUpload = { path: result.data.path, token: result.data.token };
    }

    return apiOk(request, {
      bookId,
      pdf: { path: pdfUpload.data.path, token: pdfUpload.data.token },
      cover: coverUpload,
      maxUploadBytes: maxBytes,
    });
  } catch (error) {
    reportServerError("api.uploadUrl", error, getRequestId(request));
    return apiError(request, 500, "server_error", "Could not prepare your upload. Try again.");
  }
}

export async function GET() {
  return NextResponse.json(
    { ok: false, code: "method_not_allowed", error: "Use POST." },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } },
  );
}
