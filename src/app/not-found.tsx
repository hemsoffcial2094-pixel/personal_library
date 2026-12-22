import Link from "next/link";
import { BookX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-background px-5 py-12 text-center">
      <Logo />
      <span className="mt-10 grid size-14 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
        <BookX className="size-6" aria-hidden="true" />
      </span>
      <p className="eyebrow mt-6">Error 404</p>
      <h1 className="mt-2 font-display text-5xl font-semibold leading-tight tracking-tight text-foreground">
        This page is not on the shelf
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground text-pretty">
        The address may be wrong, or the page may have moved. Go back to your library and pick up where you left off.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/dashboard">Back to my library</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Home</Link>
        </Button>
      </div>
    </div>
  );
}
