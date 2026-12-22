import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { HighlightsList } from "@/components/reader/annotation-lists";
import { getDefaultNotebookId } from "@/server/books/queries";
import { getHighlightsForUser } from "@/server/notebooks/queries";
import { requireOnboardedUser } from "@/server/auth/guards";

export const metadata: Metadata = {
  title: "Highlights",
  description: "Every highlight, underline and margin note across your books.",
};

export default async function HighlightsPage() {
  const { supabase, user, profile } = await requireOnboardedUser();
  const [highlights, defaultNotebookId] = await Promise.all([
    getHighlightsForUser(supabase, user.id),
    getDefaultNotebookId(supabase, user.id),
  ]);

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Kept passages"
        title="Highlights"
        description="Highlights, underlines and the notes attached to them. Save any highlight as a notebook entry."
      />
      <HighlightsList highlights={highlights} defaultNotebookId={defaultNotebookId} timeZone={profile.timezone} />
    </div>
  );
}
