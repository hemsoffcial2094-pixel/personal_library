"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteCollectionAction } from "@/server/actions/collections";

export function CollectionDeleteButton({ collectionId, collectionName }: { collectionId: string; collectionName: string }) {
  const router = useRouter();

  return (
    <ConfirmDialog
      trigger="Delete collection"
      title={`Delete “${collectionName}”?`}
      description="The collection is removed. The books inside it stay in your library."
      confirmLabel="Delete collection"
      destructive
      onConfirm={async () => {
        const response = await deleteCollectionAction({ collectionId });
        if (!response.ok) {
          toast.error("Could not delete this collection", { description: response.error });
          return false;
        }
        toast.success("Collection deleted.");
        router.push("/collections");
        router.refresh();
        return true;
      }}
    />
  );
}
