import Link from "next/link";
import { BookOpen } from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function Logo({
  href = "/",
  compact = false,
  className,
  onClick,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label={`${APP_NAME} home`}
      className={cn(
        "group inline-flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        className,
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
        <BookOpen className="size-[18px]" aria-hidden="true" />
      </span>
      {compact ? null : (
        <span className="min-w-0">
          <span className="block font-display text-[21px] font-semibold leading-none tracking-[0.22em] text-foreground">
            {APP_NAME}
          </span>
          <span className="mt-0.5 hidden text-[9px] font-medium uppercase tracking-[0.24em] text-muted-foreground sm:block">
            Private reading room
          </span>
        </span>
      )}
    </Link>
  );
}
