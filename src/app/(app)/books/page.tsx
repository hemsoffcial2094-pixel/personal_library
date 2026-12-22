import type { Metadata } from "next";
import { LibraryBig, Plus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Bookshelf } from "@/components/books/bookshelf";
import { UploadDialog } from "@/components/books/upload-dialog";
import { getBooks, getCollections } from "@/server/books/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { getMaxUploadMb } from "@/server/config";
import { BOOK_FILTER_VALUES, BOOK_SORT_VALUES, type BookFilter, type BookSort } from "@/lib/constants";

export const metadata: Metadata = {
  title: "My Books",
  description: "Your bookshelf, in grid or list view.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function BooksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { supabase, user, profile } = await requireOnboardedUser();

  const q = single(params.q).slice(0, 100);
  const sortParam = single(params.sort);
  const filterParam = single(params.filter);
  const sort: BookSort = (BOOK_SORT_VALUES as readonly string[]).includes(sortParam) ? (sortParam as BookSort) : "recent";
  const filter: BookFilter = (BOOK_FILTER_VALUES as readonly string[]).includes(filterParam) ? (filterParam as BookFilter) : "all";
  const page = Math.max(1, Number.parseInt(single(params.page), 10) || 1);

  const [result, collections] = await Promise.all([
    getBooks(supabase, user.id, { q, sort, filter, page }),
    getCollections(supabase, user.id),
  ]);

  return (
    <div className="grid w-full gap-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-1.5">The Collection</p>
          <h1 className="font-display text-3xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-4xl">
            My Library
          </h1>
        </div>
        <UploadDialog
          collections={collections.map((collection) => ({ id: collection.id, name: collection.name }))}
          maxUploadMb={getMaxUploadMb()}
          trigger={
            <>
              <Plus aria-hidden="true" />
              Upload PDF
            </>
          }
          triggerSize="sm"
        />
      </div>

      {result.total === 0 && !q && filter === "all" ? (
        <EmptyState
          icon={LibraryBig}
          title="Your bookshelf is empty"
          description="Upload a PDF book to begin. LIBRARY reads the page count, makes a cover and keeps the file in a private bucket."
          action={
            <UploadDialog
              collections={collections.map((collection) => ({ id: collection.id, name: collection.name }))}
              maxUploadMb={getMaxUploadMb()}
              trigger="Upload your first PDF"
              triggerSize="sm"
            />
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
          timeZone={profile.timezone}
          emptyTitle="No books match your search"
          emptyDescription="Try a different title, author or genre, or clear the filters."
        />
      )}
    </div>
  );
}
