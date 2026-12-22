import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { CollectionsManager } from "@/components/collections/collections-manager";
import { getCollections } from "@/server/books/queries";
import { requireOnboardedUser } from "@/server/auth/guards";

export const metadata: Metadata = {
  title: "Collections",
  description: "Group your books into collections.",
};

export default async function CollectionsPage() {
  const { supabase, user } = await requireOnboardedUser();
  const collections = await getCollections(supabase, user.id);

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Organize"
        title="Collections"
        description="Build shelves inside your library. Add or remove books from any book page or collection page."
      />
      <CollectionsManager collections={collections} />
    </div>
  );
}
