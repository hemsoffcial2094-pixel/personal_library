import { NextResponse } from "next/server";
import { uuidSchema } from "@/lib/validation/books";
import { getActionContext, sessionExpired } from "@/server/actions/helpers";
import { reportServerError } from "@/server/logger";
import { getRequestId } from "@/server/http";
import { buildNotebookMarkdown } from "@/server/account/export";
import { consumeRateLimits, RATE_LIMIT_MESSAGE } from "@/server/security/rate-limit";
import type { Note, Notebook } from "@/types";

function slugifyFilename(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "notebook";
}

export async function GET(request: Request) {
  const ctx = await getActionContext();
  if (!ctx) {
    const response = sessionExpired();
    return NextResponse.json(response, { status: 401 });
  }

  const rate = await consumeRateLimits(ctx.supabase, [
    { action: "notes.export", identifier: ctx.user.id, limit: 30, windowSeconds: 3600 },
  ]);
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, error: RATE_LIMIT_MESSAGE }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }

  const url = new URL(request.url);
  const parsedId = uuidSchema.safeParse(url.searchParams.get("notebookId") ?? "");
  if (!parsedId.success) {
    return NextResponse.json({ ok: false, error: "Choose a notebook to export." }, { status: 400 });
  }

  try {
    const { data: notebookData, error: notebookError } = await ctx.supabase
      .from("notebooks")
      .select("*")
      .eq("id", parsedId.data)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (notebookError) {
      reportServerError("api.exportNotes.notebook", notebookError, getRequestId(request));
      return NextResponse.json({ ok: false, error: "Could not export this notebook." }, { status: 500 });
    }
    if (!notebookData) {
      return NextResponse.json({ ok: false, error: "Notebook not found." }, { status: 404 });
    }

    const { data: notes, error: notesError } = await ctx.supabase
      .from("notes")
      .select("title, content, kind, page_reference, tags, created_at, updated_at")
      .eq("notebook_id", parsedId.data)
      .eq("user_id", ctx.user.id)
      .order("created_at", { ascending: true });
    if (notesError) {
      reportServerError("api.exportNotes.notes", notesError, getRequestId(request));
      return NextResponse.json({ ok: false, error: "Could not export this notebook." }, { status: 500 });
    }

    const notebookRow = notebookData as Record<string, unknown>;
    const notebook = {
      ...(notebookRow as unknown as Notebook),
      name: String(notebookRow.title ?? notebookRow.name ?? "Notebook"),
    };
    const noteRows = (notes ?? []).map((row) => {
      const item = row as Record<string, unknown>;
      return {
        title: String(item.title ?? ""),
        content: String(item.content ?? ""),
        kind: String(item.kind ?? "note") as Note["kind"],
        page_number: item.page_reference === null || item.page_reference === undefined ? null : Number(item.page_reference),
        tags: Array.isArray(item.tags) ? (item.tags as string[]) : [],
        created_at: String(item.created_at ?? ""),
        updated_at: String(item.updated_at ?? ""),
      };
    });
    const markdown = buildNotebookMarkdown(notebook, noteRows);
    const filename = `${slugifyFilename(notebook.name)}.md`;

    return new NextResponse(markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    reportServerError("api.exportNotes", error, getRequestId(request));
    return NextResponse.json({ ok: false, error: "Could not export this notebook." }, { status: 500 });
  }
}
