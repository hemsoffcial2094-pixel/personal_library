"use client";

import { useState } from "react";
import Image from "next/image";
import type { Book } from "@/types";
import { COVER_COLORS, type BookCoverColor } from "@/lib/constants";
import { cn } from "@/lib/utils";

type CoverBook = Pick<Book, "title" | "author" | "cover_color"> & { cover_url?: string | null };

const sizeStyles = {
  sm: { title: "text-[11px] leading-[1.2]", author: "text-[7px]", pad: "pl-[15%] pr-[9%] py-[10%]", accent: "w-4" },
  md: { title: "text-lg leading-[1.15]", author: "text-[9px]", pad: "pl-[15%] pr-[9%] py-[9%]", accent: "w-7" },
  lg: { title: "text-2xl leading-[1.12]", author: "text-[11px]", pad: "pl-[16%] pr-[10%] py-[9%]", accent: "w-10" },
} as const;

export function BookCover({
  book,
  size = "md",
  className,
  priority = false,
}: {
  book: CoverBook;
  size?: keyof typeof sizeStyles;
  className?: string;
  priority?: boolean;
}) {
  const palette = COVER_COLORS[(book.cover_color as BookCoverColor) ?? "umber"] ?? COVER_COLORS.umber;
  const styles = sizeStyles[size];
  // Track the failed URL, so a new signed URL after navigation gets a fresh chance to load.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const coverUrl = book.cover_url ?? null;
  const showImage = Boolean(coverUrl) && failedUrl !== coverUrl;

  return (
    <div
      className={cn(
        "relative aspect-[2/3] w-full overflow-hidden rounded-l-[3px] rounded-r-md shadow-soft select-none",
        className,
      )}
      style={{ backgroundColor: palette.base, color: palette.ink }}
    >
      {/* Designed fallback cover. It stays visible if the image is missing or its signed URL expired. */}
      <div
        className="absolute inset-y-0 left-0 w-[9%]"
        style={{ backgroundColor: palette.spine }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-y-0 left-[9%] w-px opacity-50"
        style={{ backgroundColor: palette.accent }}
        aria-hidden="true"
      />
      <div className={cn("relative flex h-full flex-col justify-between", styles.pad)} aria-hidden={showImage || undefined}>
        <div>
          <div className={cn("mb-2 h-px opacity-80", styles.accent)} style={{ backgroundColor: palette.accent }} />
          <p className={cn("line-clamp-4 font-display font-semibold tracking-tight", styles.title)}>{book.title}</p>
        </div>
        <div>
          <div className={cn("mb-2 h-px opacity-60", styles.accent)} style={{ backgroundColor: palette.accent }} />
          <p className={cn("line-clamp-2 font-medium uppercase tracking-[0.16em] opacity-80", styles.author)}>
            {book.author || "Unknown author"}
          </p>
        </div>
      </div>
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-px opacity-30"
        style={{ backgroundColor: palette.accent }}
        aria-hidden="true"
      />
      {showImage && coverUrl ? (
        <Image
          src={coverUrl}
          alt={`Cover of ${book.title}`}
          fill
          unoptimized
          priority={priority}
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 220px, 240px"
          className="object-cover"
          onError={() => setFailedUrl(coverUrl)}
        />
      ) : null}
    </div>
  );
}
