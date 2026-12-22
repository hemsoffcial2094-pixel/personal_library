import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { NotebookWorkspace } from "@/components/notes/notebook-workspace";
import { QuickNoteDialog } from "@/components/notes/quick-note-dialog";
import { getBookOptions, getDefaultNotebookId } from "@/server/books/queries";
import { getNotesWithMeta, getNotebooksWithMeta } from "@/server/notebooks/queries";
import { requireOnboardedUser } from "@/server/auth/guards";

export const metadata: Metadata = {
  title: "My Notes",
  description: "Your notebooks, notes and quotations in one workspace.",
};

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ notebook?: string; note?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user } = await requireOnboardedUser();
  const [notebooks, notes, books, defaultNotebookId] = await Promise.all([
    getNotebooksWithMeta(supabase, user.id),
    getNotesWithMeta(supabase, user.id),
    getBookOptions(supabase, user.id),
    getDefaultNotebookId(supabase, user.id),
  ]);

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Research desk"
        title="My Notes"
        description="A notebook for every book, plus a general notebook for ideas. Notes support Markdown, tags, page links and export."
        actions={
          <>
            <QuickNoteDialog
              notebookId={defaultNotebookId}
              trigger={
                <>
                  <Plus aria-hidden="true" />
                  Quick note
                </>
              }
              triggerVariant="outline"
              triggerSize="sm"
            />
            <Link
              href="#notebooks"
              className="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Jump to notebooks
            </Link>
          </>
        }
      />
      <div id="notebooks" className="scroll-mt-24">
        <NotebookWorkspace
          notebooks={notebooks}
          notes={notes}
          books={books}
          defaultNotebookId={defaultNotebookId}
          initialNotebookId={params.notebook}
          initialNoteId={params.note}
        />
      </div>
    </div>
  );
}
