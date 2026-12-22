"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App section error:", error.message);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-destructive/25 bg-destructive/10 text-destructive-foreground dark:text-[#f08a7e]">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-3xl font-semibold leading-tight tracking-tight text-foreground">
        This section could not load
      </h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground text-pretty">
        Your library is safe. Try again, or go back to your dashboard.
      </p>
      {error.digest ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Reference: <span className="font-mono">{error.digest}</span>
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw aria-hidden="true" />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
