import { AppShell } from "@/components/layout/app-shell";
import { getCollections, getDefaultNotebookId } from "@/server/books/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { getMaxUploadMb } from "@/server/config";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, profile } = await requireOnboardedUser();

  const [collections, notebookId] = await Promise.all([
    getCollections(supabase, user.id),
    getDefaultNotebookId(supabase, user.id),
  ]);

  return (
    <AppShell
      profile={profile}
      email={user.email}
      collections={collections}
      notebookId={notebookId}
      maxUploadMb={getMaxUploadMb()}
    >
      {children}
    </AppShell>
  );
}
