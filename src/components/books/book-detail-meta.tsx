"use client";

import { useState } from "react";
import { apiDownloadBook } from "@/lib/download";

/** A button that asks the server for a fresh short-lived PDF link, then opens it. */
export function DownloadPdfButton({ bookId }: { bookId: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload() {
    setPending(true);
    setError(null);
    try {
      const result = await apiDownloadBook(bookId);
      if (!result.ok) {
        setError(result.error ?? "Could not download this PDF.");
        return;
      }
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch {
      setError("Could not download this PDF. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-1.5">
      <button
        type="button"
        onClick={() => void handleDownload()}
        disabled={pending}
        className="inline-flex h-8 w-fit items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
      >
        {pending ? "Preparing link…" : "Download PDF"}
      </button>
      {error ? (
        <p role="alert" className="text-xs text-destructive-foreground dark:text-[#f08a7e]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
