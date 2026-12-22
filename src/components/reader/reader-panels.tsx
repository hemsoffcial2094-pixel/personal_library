"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

export interface OutlineEntry {
  title: string;
  dest: string | unknown[] | null;
  items?: OutlineEntry[];
}
import {
  Bookmark,
  ChevronRight,
  Highlighter,
  List,
  ListTree,
  Loader2,
  Search,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HIGHLIGHT_COLORS, type HighlightColor } from "@/lib/constants";
import { findTextMatches, joinPdfText, type PdfTextItemLike } from "@/lib/pdf/search";
import { truncate } from "@/lib/utils";
import type { Annotation, Bookmark as BookmarkType, Highlight } from "@/types";

export type PanelTab = "thumbnails" | "outline" | "search" | "notes";

const TABS: { value: PanelTab; label: string; icon: typeof List }[] = [
  { value: "thumbnails", label: "Pages", icon: List },
  { value: "outline", label: "Contents", icon: ListTree },
  { value: "search", label: "Search in book", icon: Search },
  { value: "notes", label: "Annotations", icon: Highlighter },
];

function colorOf(color: string) {
  return HIGHLIGHT_COLORS[(color as HighlightColor) ?? "amber"] ?? HIGHLIGHT_COLORS.amber;
}

function Thumbnail({
  pdfDoc,
  pageNumber,
  active,
  onSelect,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onSelect: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = buttonRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 150 / base.width });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;
        const render = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        task = render;
        await render.promise;
      } catch {
        // A cancelled or failed thumbnail stays blank; the page can still be opened.
      }
    })();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // Ignore cancellation errors.
      }
    };
  }, [visible, pdfDoc, pageNumber]);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onSelect}
      aria-label={`Go to page ${pageNumber}`}
      aria-current={active ? "page" : undefined}
      className={[
        "flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
        active ? "border-primary bg-primary/10" : "border-transparent hover:bg-accent",
      ].join(" ")}
    >
      <span className="grid w-[72px] shrink-0 place-items-center overflow-hidden rounded border border-border bg-white">
        <canvas ref={canvasRef} className="block max-w-full" aria-hidden="true" />
      </span>
      <span className="text-sm font-medium tabular-nums">Page {pageNumber}</span>
    </button>
  );
}

function OutlineList({
  items,
  pdfDoc,
  onGoToPage,
  depth = 0,
}: {
  items: OutlineEntry[];
  pdfDoc: PDFDocumentProxy;
  onGoToPage: (page: number) => void;
  depth?: number;
}) {
  return (
    <ul className={depth > 0 ? "ml-3 border-l border-border pl-2" : "grid gap-0.5"}>
      {items.map((item, index) => (
        <li key={`${item.title}-${index}`}>
          <button
            type="button"
            onClick={async () => {
              try {
                let dest: unknown = item.dest;
                if (typeof dest === "string") dest = await pdfDoc.getDestination(dest);
                if (!Array.isArray(dest) || dest.length === 0) return;
                const target: unknown = dest[0];
                let pageIndex = -1;
                if (typeof target === "number") pageIndex = target;
                else if (target && typeof target === "object") pageIndex = await pdfDoc.getPageIndex(target as Parameters<PDFDocumentProxy["getPageIndex"]>[0]);
                if (pageIndex >= 0) onGoToPage(pageIndex + 1);
              } catch {
                // Ignore destinations that the PDF cannot resolve.
              }
            }}
            className="flex w-full items-start gap-1.5 rounded-md px-2 py-1.5 text-left text-sm text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <ChevronRight className="mt-0.5 size-3.5 shrink-0 opacity-50" aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-snug">{item.title}</span>
          </button>
          {item.items && item.items.length > 0 && depth < 3 ? (
            <OutlineList items={item.items} pdfDoc={pdfDoc} onGoToPage={onGoToPage} depth={depth + 1} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function SearchPanel({ pdfDoc, onGoToPage }: { pdfDoc: PDFDocumentProxy; onGoToPage: (page: number) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ page: number; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [scanned, setScanned] = useState(0);
  const [searched, setSearched] = useState(false);
  const cancelRef = useRef(false);

  useEffect(() => () => { cancelRef.current = true; }, []);

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const needle = query.replace(/\s+/g, " ").trim();
    if (needle.length < 2 || searching) return;
    cancelRef.current = false;
    setSearching(true);
    setSearched(true);
    setResults([]);
    setScanned(0);
    const found: { page: number; snippet: string }[] = [];
    const maxResults = 100;
    try {
      for (let page = 1; page <= pdfDoc.numPages; page += 1) {
        if (cancelRef.current || found.length >= maxResults) break;
        const pdfPage = await pdfDoc.getPage(page);
        const content = await pdfPage.getTextContent();
        const text = joinPdfText(content.items as unknown as PdfTextItemLike[]);
        for (const match of findTextMatches(text, needle, 10)) {
          found.push({ page, snippet: match.snippet });
          if (found.length >= maxResults) break;
        }
        setScanned(page);
      }
      if (!cancelRef.current) setResults(found);
    } catch {
      if (!cancelRef.current) setResults(found);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="grid gap-3">
      <form onSubmit={handleSearch} className="flex gap-2" role="search">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Word or phrase in this book"
          aria-label="Search inside this book"
          disabled={searching}
          className="h-9"
        />
        <Button type="submit" size="sm" loading={searching} className="h-9">
          {searching ? "" : "Find"}
        </Button>
      </form>
      {searching ? (
        <p className="flex items-center gap-2 text-xs opacity-70" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Searching page {scanned} of {pdfDoc.numPages}…
        </p>
      ) : null}
      {searched && !searching ? (
        <p className="text-xs opacity-70">
          {results.length === 0
            ? "No matches found in the text of this PDF."
            : `${results.length}${results.length >= 100 ? "+" : ""} matches across ${new Set(results.map((item) => item.page)).size} pages.`}
        </p>
      ) : null}
      <ul className="grid gap-1.5">
        {results.map((result, index) => (
          <li key={`${result.page}-${index}`}>
            <button
              type="button"
              onClick={() => onGoToPage(result.page)}
              className="w-full rounded-lg border border-border px-3 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <span className="eyebrow block">Page {result.page}</span>
              <span className="mt-1 block text-xs leading-relaxed">{result.snippet}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReaderPanelContent({
  tab,
  pdfDoc,
  pageNumber,
  onGoToPage,
  bookmarks,
  highlights,
  annotations,
  onDeleteBookmark,
  onDeleteHighlight,
  onDeleteAnnotation,
}: {
  tab: PanelTab;
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  onGoToPage: (page: number) => void;
  bookmarks: BookmarkType[];
  highlights: Highlight[];
  annotations: Annotation[];
  onDeleteBookmark: (id: string) => void;
  onDeleteHighlight: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
}) {
  const [outline, setOutline] = useState<OutlineEntry[] | null>(null);

  useEffect(() => {
    if (tab !== "outline") return;
    let cancelled = false;
    pdfDoc
      .getOutline()
      .then((items) => {
        if (!cancelled) setOutline((items ?? []) as unknown as OutlineEntry[]);
      })
      .catch(() => {
        if (!cancelled) setOutline([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, pdfDoc]);

  if (tab === "thumbnails") {
    return (
      <ul className="grid gap-1.5">
        {Array.from({ length: pdfDoc.numPages }, (_, index) => index + 1).map((page) => (
          <li key={page}>
            <Thumbnail pdfDoc={pdfDoc} pageNumber={page} active={page === pageNumber} onSelect={() => onGoToPage(page)} />
          </li>
        ))}
      </ul>
    );
  }

  if (tab === "outline") {
    if (outline === null) {
      return (
        <p className="flex items-center gap-2 px-2 py-4 text-xs opacity-70" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Reading the table of contents…
        </p>
      );
    }
    if (outline.length === 0) {
      return <p className="px-2 py-4 text-sm leading-relaxed opacity-70">This PDF has no embedded table of contents. Use Pages or Search to move around.</p>;
    }
    return <OutlineList items={outline} pdfDoc={pdfDoc} onGoToPage={onGoToPage} />;
  }

  if (tab === "search") {
    return <SearchPanel pdfDoc={pdfDoc} onGoToPage={onGoToPage} />;
  }

  return (
    <div className="grid gap-5">
      <section>
        <h3 className="eyebrow mb-2 flex items-center gap-1.5">
          <Bookmark className="size-3.5" aria-hidden="true" />
          Bookmarks ({bookmarks.length})
        </h3>
        {bookmarks.length === 0 ? (
          <p className="text-xs leading-relaxed opacity-70">No bookmarks yet. Use the bookmark button in the top bar or press B.</p>
        ) : (
          <ul className="grid gap-1.5">
            {bookmarks.map((bookmark) => (
              <li key={bookmark.id} className="flex items-center gap-1 rounded-lg border border-border px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => onGoToPage(bookmark.page_number)}
                  className="min-w-0 flex-1 rounded px-1 py-0.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <span className="block truncate text-sm font-medium">{bookmark.label}</span>
                  <span className="block text-[11px] opacity-70">Page {bookmark.page_number}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteBookmark(bookmark.id)}
                  aria-label={`Remove bookmark ${bookmark.label}`}
                  className="grid size-7 shrink-0 place-items-center rounded-md opacity-70 outline-none transition-colors hover:bg-accent hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="eyebrow mb-2 flex items-center gap-1.5">
          <Highlighter className="size-3.5" aria-hidden="true" />
          Highlights ({highlights.length})
        </h3>
        {highlights.length === 0 ? (
          <p className="text-xs leading-relaxed opacity-70">No highlights yet. Select text on a page to highlight or underline it.</p>
        ) : (
          <ul className="grid gap-1.5">
            {highlights.map((highlight) => (
              <li key={highlight.id} className="flex items-start gap-1 rounded-lg border border-border px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => onGoToPage(highlight.page_number)}
                  className="min-w-0 flex-1 rounded px-1 py-0.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <span className="block border-l-2 pl-2 text-xs italic leading-snug" style={{ borderColor: colorOf(highlight.color).swatch }}>
                    {truncate(highlight.selected_text, 120)}
                  </span>
                  {highlight.note ? <span className="mt-1 block text-[11px] opacity-80">{truncate(highlight.note, 90)}</span> : null}
                  <span className="mt-1 block text-[11px] opacity-60">Page {highlight.page_number} · {highlight.kind === "underline" ? "Underline" : "Highlight"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteHighlight(highlight.id)}
                  aria-label="Remove highlight"
                  className="grid size-7 shrink-0 place-items-center rounded-md opacity-70 outline-none transition-colors hover:bg-accent hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="eyebrow mb-2 flex items-center gap-1.5">
          <StickyNote className="size-3.5" aria-hidden="true" />
          Margin notes ({annotations.length})
        </h3>
        {annotations.length === 0 ? (
          <p className="text-xs leading-relaxed opacity-70">No margin notes yet. Turn on the note tool, then click anywhere on a page.</p>
        ) : (
          <ul className="grid gap-1.5">
            {annotations.map((annotation) => (
              <li key={annotation.id} className="flex items-start gap-1 rounded-lg border border-border px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => onGoToPage(annotation.page_number)}
                  className="min-w-0 flex-1 rounded px-1 py-0.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <span className="block text-xs leading-relaxed">{truncate(annotation.content, 140)}</span>
                  <span className="mt-1 block text-[11px] opacity-60">Page {annotation.page_number}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteAnnotation(annotation.id)}
                  aria-label="Remove margin note"
                  className="grid size-7 shrink-0 place-items-center rounded-md opacity-70 outline-none transition-colors hover:bg-accent hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function ReaderPanel({
  tab,
  onTabChange,
  onClose,
  children,
}: {
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <aside
      aria-label="Reader tools"
      className="absolute inset-y-0 left-0 z-40 flex w-[min(21rem,88vw)] flex-col border-r border-[var(--reader-border)] bg-[var(--reader-surface)] text-[var(--reader-text)] shadow-2xl lg:static lg:z-auto lg:w-80 lg:shrink-0 lg:shadow-none"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--reader-border)] px-3 py-2">
        <div className="flex flex-1 flex-wrap gap-1" role="tablist" aria-label="Reader panels">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = item.value === tab;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(item.value)}
                title={item.label}
                className={[
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                  active ? "bg-primary/15 text-primary" : "opacity-75 hover:bg-accent hover:opacity-100",
                ].join(" ")}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reader panel"
          className="grid size-7 shrink-0 place-items-center rounded-md opacity-70 outline-none transition-colors hover:bg-accent hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
    </aside>
  );
}
