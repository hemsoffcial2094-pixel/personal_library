import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { BookTile } from "@/components/books/book-tile";
import { Button } from "@/components/ui/button";
import { getBooks } from "@/server/books/queries";
import { requireOnboardedUser } from "@/server/auth/guards";

export const metadata: Metadata = {
  title: "Currently Reading",
  description: "Books you have started but not finished.",
};

export default async function ReadingPage() {
  const { supabase, user, profile } = await requireOnboardedUser();
  const [reading, started] = await Promise.all([
    getBooks(supabase, user.id, { filter: "reading", sort: "recent", page: 1, pageSize: 48 }),
    getBooks(supabase, user.id, { filter: "all", sort: "recent", page: 1, pageSize: 48, openedOnly: true }),
  ]);

  const inProgress = started.books.filter((book) => book.status !== "completed");
  const books = inProgress.length > 0 ? inProgress : reading.books;

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="In progress"
        title="Currently Reading"
        description="Books you have opened but not finished, most recent first. Your place is saved on every page turn."
      />

      {books.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No books in progress"
          description="Open any book and start reading. It will appear here so you can pick it up again."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/books">Browse my books</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {books.map((book, index) => (
            <li key={book.id}>
              <BookTile book={book} timeZone={profile.timezone} priority={index < 4} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
