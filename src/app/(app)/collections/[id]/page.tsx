import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FolderOpen } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Bookshelf } from "@/components/books/bookshelf";
import { CollectionDeleteButton } from "@/components/collections/collection-delete-button";
import { Button } from "@/components/ui/button";
import { getBooks } from "@/server/books/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { BOOK_FILTER_VALUES, BOOK_SORT_VALUES, COVER_COLORS, type BookFilter, type BookSort, type BookCoverColor } from "@/lib/constants";
import { uuidSchema } from "@/lib/validation/books";
import type { Collection } from "@/types";

export const metadata: Metadata = {
  title: "Collection",
  description: "Books in this collection.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function CollectionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const query = await searchParams;
  const { supabase, user, profile } = await requireOnboardedUser();

  const { data: collectionData, error } = await supabase
    .from("collections")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !collectionData) notFound();
  const collection = collectionData as Collection;

  const q = single(query.q).slice(0, 100);
  const sortParam = single(query.sort);
  const filterParam = single(query.filter);
  const sort: BookSort = (BOOK_SORT_VALUES as readonly string[]).includes(sortParam) ? (sortParam as BookSort) : "recent";
  const filter: BookFilter = (BOOK_FILTER_VALUES as readonly string[]).includes(filterParam) ? (filterParam as BookFilter) : "all";
  const page = Math.max(1, Number.parseInt(single(query.page), 10) || 1);
  const palette = COVER_COLORS[(collection.color as BookCoverColor) ?? "umber"] ?? COVER_COLORS.umber;

  const result = await getBooks(supabase, user.id, { q, sort, filter, collectionId: id, page });

  return (
    <div className="grid w-full gap-7">
      <div>
        <Link
          href="/collections"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All collections
        </Link>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span
            className="mt-1 grid size-12 shrink-0 place-items-center rounded-xl"
            style={{ backgroundColor: palette.base, color: palette.ink }}
            aria-hidden="true"
          >
            <FolderOpen className="size-5" />
          </span>
          <PageHeader
            eyebrow={`Collection · ${result.total} ${result.total === 1 ? "book" : "books"}`}
            title={collection.name}
            description={collection.description || undefined}
            className="min-w-0"
          />
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <CollectionDeleteButton collectionId={collection.id} collectionName={collection.name} />
        </div>
      </div>

      {result.total === 0 && !q && filter === "all" ? (
        <EmptyState
          icon={FolderOpen}
          title="This collection is empty"
          description="Open any book and tick this collection to add it. Or open your full bookshelf to pick books."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/books">Browse my books</Link>
            </Button>
          }
        />
      ) : (
        <Bookshelf
          key={`${q}|${sort}|${filter}|${result.page}`}
          books={result.books}
          total={result.total}
          page={result.page}
          pageCount={result.pageCount}
          q={q}
          sort={sort}
          filter={filter}
          collectionId={collection.id}
          timeZone={profile.timezone}
          emptyTitle="No books match your search"
          emptyDescription="Try another title, author or genre, or clear the filters."
        />
      )}
    </div>
  );
}

