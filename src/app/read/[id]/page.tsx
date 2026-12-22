import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PdfReader } from "@/components/reader/pdf-reader";
import { getReaderData } from "@/server/reader/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { uuidSchema } from "@/lib/validation/books";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return { title: "Reader" };
  const { supabase, user } = await requireOnboardedUser();
  const book = await supabase.from("books").select("title").eq("id", id).eq("user_id", user.id).maybeSingle();
  return {
    title: book.data?.title ? `Reading ${String(book.data.title)}` : "Reader",
    description: "Private distraction-free PDF reader.",
  };
}

export default async function ReaderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const { supabase, user, profile } = await requireOnboardedUser();
  const data = await getReaderData(supabase, user.id, id);
  if (!data) notFound();

  const query = await searchParams;
  const requested = Number.parseInt(query.page ?? "", 10);
  const requestedPage = Number.isFinite(requested) && requested >= 1 ? Math.min(requested, data.book.page_count) : null;

  const bookNotebook = data.notebooks.find((notebook) => notebook.kind === "book" && notebook.book_id === id);
  const progress = data.book.progress;

  return (
    <PdfReader
      book={{
        id: data.book.id,
        title: data.book.title,
        author: data.book.author,
        page_count: data.book.page_count,
      }}
      fileUrl={data.fileUrl}
      bookmarks={data.bookmarks}
      highlights={data.highlights}
      annotations={data.annotations}
      notebookId={bookNotebook?.id ?? null}
      initialTheme={profile.reading_theme}
      initialPage={progress?.current_page ?? 1}
      initialPosition={progress?.scroll_position ?? 0}
      requestedPage={requestedPage}
    />
  );
}
