import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { BookmarksList } from "@/components/reader/annotation-lists";
import { getBookmarksForUser } from "@/server/notebooks/queries";
import { requireOnboardedUser } from "@/server/auth/guards";

export const metadata: Metadata = {
  title: "Bookmarks",
  description: "Every page you marked across your library.",
};

export default async function BookmarksPage() {
  const { supabase, user, profile } = await requireOnboardedUser();
  const bookmarks = await getBookmarksForUser(supabase, user.id);

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Saved pages"
        title="Bookmarks"
        description="Pages you marked in the reader. Jump straight back to any of them."
      />
      <BookmarksList bookmarks={bookmarks} timeZone={profile.timezone} />
    </div>
  );
}
