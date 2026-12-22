"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Loader2,
  Minus,
  NotebookPen,
  Palette,
  PanelLeft,
  Plus,
  StickyNote,
  Underline,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ReaderPanel, ReaderPanelContent, type PanelTab } from "@/components/reader/reader-panels";
import {
  HIGHLIGHT_COLOR_KEYS,
  HIGHLIGHT_COLORS,
  READING_THEMES,
  type HighlightColor,
} from "@/lib/constants";
import { domRectsToNormalized, rectToPercentStyle } from "@/lib/pdf/geometry";
import { apiDownloadBook } from "@/lib/download";
import { clamp } from "@/lib/utils";
import {
  createAnnotationAction,
  createBookmarkAction,
  createHighlightAction,
  deleteAnnotationAction,
  deleteBookmarkAction,
  deleteHighlightAction,
  updateReaderThemeAction,
} from "@/server/actions/reader";
import { openBookNotebookAction } from "@/server/actions/notes";
import type { Annotation, Bookmark as BookmarkType, Highlight, NormalizedRect, ReadingTheme } from "@/types";

interface PendingSelection {
  text: string;
  rects: NormalizedRect[];
  x: number;
  y: number;
}

interface ComposerState {
  x: number;
  y: number;
}

const ZOOM_STEPS = [0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5];

function titleCaseColor(color: string): string {
  return HIGHLIGHT_COLORS[(color as HighlightColor) ?? "amber"]?.label ?? "Amber";
}

export function PdfReader({
  book,
  fileUrl,
  bookmarks: initialBookmarks,
  highlights: initialHighlights,
  annotations: initialAnnotations,
  notebookId: initialNotebookId,
  initialTheme,
  initialPage,
  initialPosition,
  requestedPage,
}: {
  book: { id: string; title: string; author: string; page_count: number };
  fileUrl: string;
  bookmarks: BookmarkType[];
  highlights: Highlight[];
  annotations: Annotation[];
  notebookId: string | null;
  initialTheme: ReadingTheme;
  initialPage: number;
  initialPosition: number;
  requestedPage: number | null;
}) {
  const router = useRouter();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [pageNumber, setPageNumber] = useState(1);
  const [jumpPage, setJumpPage] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(900);
  const [pageRendering, setPageRendering] = useState(false);

  const [theme, setTheme] = useState<ReadingTheme>(initialTheme);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("thumbnails");

  const [bookmarks, setBookmarks] = useState<BookmarkType[]>(initialBookmarks);
  const [highlights, setHighlights] = useState<Highlight[]>(initialHighlights);
  const [annotations, setAnnotations] = useState<Annotation[]>(initialAnnotations);

  const [selection, setSelection] = useState<PendingSelection | null>(null);
  const [selectionKind, setSelectionKind] = useState<"highlight" | "underline">("highlight");
  const [selectionNoteOpen, setSelectionNoteOpen] = useState(false);
  const [selectionNote, setSelectionNote] = useState("");
  const [savingHighlight, setSavingHighlight] = useState(false);

  const [annotationMode, setAnnotationMode] = useState(false);
  const [composer, setComposer] = useState<ComposerState | null>(null);
  const [composerText, setComposerText] = useState("");
  const [composerColor, setComposerColor] = useState<HighlightColor>("amber");
  const [savingAnnotation, setSavingAnnotation] = useState(false);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);

  const [bookmarkOpen, setBookmarkOpen] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState("");
  const [bookmarkColor, setBookmarkColor] = useState<HighlightColor>("amber");
  const [savingBookmark, setSavingBookmark] = useState(false);

  const [notebookId, setNotebookId] = useState<string | null>(initialNotebookId);
  const [openingNotebook, setOpeningNotebook] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageWrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const pdfjsRef = useRef<typeof import("pdfjs-dist") | null>(null);

  const pageRef = useRef(1);
  const secondsRef = useRef(0);
  const restorePositionRef = useRef(initialPosition > 0 ? clamp(initialPosition, 0, 1) : 0);
  const previousPageRef = useRef(1);

  const pageHighlights = useMemo(() => highlights.filter((item) => item.page_number === pageNumber), [highlights, pageNumber]);
  const pageAnnotations = useMemo(() => annotations.filter((item) => item.page_number === pageNumber), [annotations, pageNumber]);
  const activeAnnotation = pageAnnotations.find((item) => item.id === activeAnnotationId) ?? null;
  const activeBookmarkCount = bookmarks.filter((item) => item.page_number === pageNumber).length;

  useEffect(() => {
    pageRef.current = pageNumber;
  }, [pageNumber]);

  // Load the PDF through a private, short-lived signed URL.
  useEffect(() => {
    let cancelled = false;
    let loadedTask: { destroy: () => Promise<void> } | null = null;

    async function load(url: string, allowRefresh: boolean) {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        pdfjsRef.current = pdfjs;
        const task = pdfjs.getDocument({
          url,
          cMapUrl: "/pdfjs/cmaps/",
          standardFontDataUrl: "/pdfjs/standard_fonts/",
          wasmUrl: "/pdfjs/wasm/",
        });
        const doc = await task.promise;
        if (cancelled) {
          void task.destroy().catch(() => undefined);
          return;
        }
        loadedTask = task;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        const startPage = clamp(requestedPage ?? initialPage ?? 1, 1, doc.numPages);
        previousPageRef.current = startPage;
        pageRef.current = startPage;
        setPageNumber(startPage);
        setStatus("ready");
      } catch {
        if (cancelled) return;
        if (allowRefresh) {
          const link = await apiDownloadBook(book.id).catch(() => null);
          if (!cancelled && link?.ok) {
            await load(link.url, false);
            return;
          }
        }
        if (!cancelled) setStatus("error");
      }
    }

    void load(fileUrl, true);

    return () => {
      cancelled = true;
      if (loadedTask) void loadedTask.destroy().catch(() => undefined);
    };
  }, [book.id, fileUrl, initialPage, requestedPage]);

  // Track the readable width of the page area.
  useEffect(() => {
    const node = scrollContainerRef.current;
    if (!node) return;
    const update = () => setContainerWidth(Math.max(320, node.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [status]);

  // Render the current page to canvas and place the selectable text layer over it.
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    (async () => {
      try {
        setPageRendering(true);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const targetWidth = Math.min(1080, Math.max(260, containerWidth - 16)) * zoom;
        const scale = targetWidth / base.width;
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        const textContainer = textLayerRef.current;
        const wrapper = pageWrapperRef.current;
        if (!canvas || !textContainer || !wrapper) return;

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cssWidth = Math.floor(viewport.width);
        const cssHeight = Math.floor(viewport.height);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;
        wrapper.style.width = `${cssWidth}px`;
        wrapper.style.height = `${cssHeight}px`;
        wrapper.style.setProperty("--total-scale-factor", String(viewport.scale));
        wrapper.style.setProperty("--scale-round-x", "1px");
        wrapper.style.setProperty("--scale-round-y", "1px");

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) throw new Error("Canvas is not available.");
        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await renderTask.promise;
        if (cancelled) return;

        const textContent = await page.getTextContent();
        if (cancelled) return;
        textContainer.replaceChildren();
        textContainer.style.width = `${cssWidth}px`;
        textContainer.style.height = `${cssHeight}px`;
        textContainer.style.setProperty("--total-scale-factor", String(viewport.scale));
        const pdfjs = pdfjsRef.current;
        if (pdfjs) {
          const textLayer = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textContainer,
            viewport,
          });
          await textLayer.render();
          if (cancelled) {
            textLayer.cancel();
            return;
          }
        }
        setPageRendering(false);

        // Restore the saved scroll position once, after the first page is drawn.
        const scrollNode = scrollContainerRef.current;
        if (scrollNode && restorePositionRef.current > 0) {
          const fraction = restorePositionRef.current;
          restorePositionRef.current = 0;
          window.requestAnimationFrame(() => {
            const maxScroll = scrollNode.scrollHeight - scrollNode.clientHeight;
            if (maxScroll > 0) scrollNode.scrollTop = fraction * maxScroll;
          });
        }
      } catch (error) {
        if (cancelled) return;
        const name = error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
        if (name === "RenderingCancelledException") return;
        setPageRendering(false);
        toast.error("This page could not be drawn", { description: "Try zooming or moving to another page." });
      }
    })();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation errors.
      }
    };
  }, [pdfDoc, pageNumber, zoom, containerWidth]);

  // Remember the last used reading background on the profile.
  function changeTheme(next: ReadingTheme) {
    setTheme(next);
    void updateReaderThemeAction(next).catch(() => undefined);
  }

  const getScrollFraction = useCallback((): number => {
    const node = scrollContainerRef.current;
    if (!node) return 0;
    const max = node.scrollHeight - node.clientHeight;
    if (max <= 0) return 0;
    return clamp(node.scrollTop / max, 0, 1);
  }, []);

  const flushProgress = useCallback(
    async (options?: { beacon?: boolean }) => {
      if (!pdfDoc) return;
      const total = pdfDoc.numPages;
      let seconds = Math.floor(secondsRef.current);
      if (seconds > 120) {
        seconds = 120;
        secondsRef.current -= 120;
      } else {
        secondsRef.current = Math.max(0, secondsRef.current - seconds);
      }
      const body = JSON.stringify({
        bookId: book.id,
        page: clamp(pageRef.current, 1, total),
        totalPages: total,
        seconds,
        position: getScrollFraction(),
      });
      try {
        if (options?.beacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
          const blob = new Blob([body], { type: "application/json" });
          navigator.sendBeacon(`/api/books/${book.id}/progress`, blob);
          return;
        }
        const response = await fetch(`/api/books/${book.id}/progress`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        });
        if (!response.ok) secondsRef.current += seconds;
      } catch {
        secondsRef.current += seconds;
      }
    },
    [book.id, pdfDoc, getScrollFraction],
  );

  // Count active reading time, flush on a timer, on page changes, when the tab hides and when leaving.
  useEffect(() => {
    if (status !== "ready") return;

    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") secondsRef.current += 1;
    }, 1000);
    const interval = window.setInterval(() => void flushProgress(), 30000);
    const firstHeartbeat = window.setTimeout(() => void flushProgress(), 4000);

    const onVisibility = () => {
      if (document.visibilityState === "hidden") void flushProgress({ beacon: true });
    };
    const onPageHide = () => void flushProgress({ beacon: true });

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(interval);
      window.clearTimeout(firstHeartbeat);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      void flushProgress({ beacon: true });
    };
  }, [status, flushProgress]);

  useEffect(() => {
    if (status !== "ready") return;
    if (previousPageRef.current !== pageNumber) {
      previousPageRef.current = pageNumber;
      void flushProgress();
    }
  }, [pageNumber, status, flushProgress]);

  const goToPage = useCallback(
    (target: number) => {
      setSelection(null);
      setSelectionNoteOpen(false);
      setActiveAnnotationId(null);
      setComposer(null);
      if (!pdfDoc) return;
      const next = clamp(Math.trunc(target), 1, pdfDoc.numPages);
      restorePositionRef.current = 0;
      setJumpPage(null);
      setPageNumber((current) => {
        if (next === current) scrollContainerRef.current?.scrollTo({ top: 0 });
        return next;
      });
      scrollContainerRef.current?.scrollTo({ top: 0 });
    },
    [pdfDoc],
  );

  const zoomOut = useCallback(() => {
    setZoom((current) => {
      const lower = [...ZOOM_STEPS].reverse().find((step) => step < current - 0.001);
      return lower ?? ZOOM_STEPS[0];
    });
  }, []);

  const zoomIn = useCallback(() => {
    setZoom((current) => ZOOM_STEPS.find((step) => step > current + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  }, []);

  // Keyboard shortcuts: arrows page, +/- zoom, B bookmark, Escape closes things.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goToPage(pageRef.current - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goToPage(pageRef.current + 1);
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        zoomIn();
      } else if (event.key === "-") {
        event.preventDefault();
        zoomOut();
      } else if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        openBookmarkDialog();
      } else if (event.key === "Escape") {
        setSelection(null);
        setSelectionNoteOpen(false);
        setComposer(null);
        setActiveAnnotationId(null);
        setAnnotationMode(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function openBookmarkDialog() {
    setBookmarkLabel(`Page ${pageRef.current}`);
    setBookmarkColor("amber");
    setBookmarkOpen(true);
  }

  function handleSelectionEnd() {
    if (annotationMode) return;
    window.setTimeout(() => {
      const wrapper = pageWrapperRef.current;
      const textLayer = textLayerRef.current;
      const sel = window.getSelection();
      if (!wrapper || !textLayer || !sel || sel.isCollapsed || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!textLayer.contains(range.commonAncestorContainer)) return;
      const text = sel.toString().replace(/\s+/g, " ").trim().slice(0, 5000);
      if (!text) return;
      const pageRect = wrapper.getBoundingClientRect();
      const rects = domRectsToNormalized(range.getClientRects(), {
        left: pageRect.left,
        top: pageRect.top,
        right: pageRect.right,
        bottom: pageRect.bottom,
        width: pageRect.width,
        height: pageRect.height,
      });
      if (rects.length === 0) return;
      const firstRect = range.getBoundingClientRect();
      setSelection({
        text,
        rects,
        x: firstRect.left + firstRect.width / 2,
        y: firstRect.top,
      });
      setSelectionNoteOpen(false);
      setSelectionNote("");
      setSelectionKind("highlight");
    }, 10);
  }

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
    setSelectionNoteOpen(false);
    setSelectionNote("");
  }

  async function saveHighlight(color: HighlightColor) {
    if (!selection || savingHighlight) return;
    setSavingHighlight(true);
    try {
      const result = await createHighlightAction({
        bookId: book.id,
        pageNumber,
        kind: selectionKind,
        color,
        selectedText: selection.text,
        rects: selection.rects,
        note: selectionNoteOpen ? selectionNote.trim() : "",
        tags: [],
      });
      if (!result.ok || !result.data) {
        toast.error("Could not save this highlight", { description: result.error });
        return;
      }
      setHighlights((current) => [...current, result.data as Highlight]);
      toast.success(result.data.note ? "Highlight and note saved." : "Highlight saved.");
      clearSelection();
    } catch {
      toast.error("Could not save this highlight", { description: "Check your connection and try again." });
    } finally {
      setSavingHighlight(false);
    }
  }

  function handlePageClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!annotationMode || !pageWrapperRef.current) return;
    const rect = pageWrapperRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    setComposer({ x, y });
    setComposerText("");
    setComposerColor("amber");
    setActiveAnnotationId(null);
  }

  async function saveAnnotation() {
    if (!composer || savingAnnotation) return;
    const content = composerText.trim();
    if (!content) {
      toast.error("Write a note first.");
      return;
    }
    setSavingAnnotation(true);
    try {
      const result = await createAnnotationAction({
        bookId: book.id,
        pageNumber,
        content,
        color: composerColor,
        position: { x: composer.x, y: composer.y },
      });
      if (!result.ok || !result.data) {
        toast.error("Could not save this note", { description: result.error });
        return;
      }
      setAnnotations((current) => [...current, result.data as Annotation]);
      setComposer(null);
      setComposerText("");
      toast.success("Margin note saved.");
    } catch {
      toast.error("Could not save this note", { description: "Check your connection and try again." });
    } finally {
      setSavingAnnotation(false);
    }
  }

  async function saveBookmark() {
    const label = bookmarkLabel.trim();
    if (!label) {
      toast.error("Add a label for this bookmark.");
      return;
    }
    if (label.length > 120) {
      toast.error("Keep the label under 120 characters.");
      return;
    }
    if (savingBookmark) return;
    setSavingBookmark(true);
    try {
      const result = await createBookmarkAction({
        bookId: book.id,
        pageNumber,
        label,
        position: getScrollFraction(),
        color: bookmarkColor,
      });
      if (!result.ok || !result.data) {
        toast.error("Could not save this bookmark", { description: result.error });
        return;
      }
      setBookmarks((current) => [...current, result.data as BookmarkType]);
      setBookmarkOpen(false);
      toast.success(`Bookmark saved on page ${pageNumber}.`);
    } catch {
      toast.error("Could not save this bookmark", { description: "Check your connection and try again." });
    } finally {
      setSavingBookmark(false);
    }
  }

  async function removeBookmark(id: string) {
    const result = await deleteBookmarkAction({ id }).catch(() => null);
    if (!result?.ok) {
      toast.error("Could not remove this bookmark", { description: result?.error });
      return;
    }
    setBookmarks((current) => current.filter((item) => item.id !== id));
  }

  async function removeHighlight(id: string) {
    const result = await deleteHighlightAction({ id }).catch(() => null);
    if (!result?.ok) {
      toast.error("Could not remove this highlight", { description: result?.error });
      return;
    }
    setHighlights((current) => current.filter((item) => item.id !== id));
  }

  async function removeAnnotation(id: string) {
    const result = await deleteAnnotationAction({ id }).catch(() => null);
    if (!result?.ok) {
      toast.error("Could not remove this note", { description: result?.error });
      return;
    }
    setAnnotations((current) => current.filter((item) => item.id !== id));
    if (activeAnnotationId === id) setActiveAnnotationId(null);
  }

  async function openNotebook() {
    if (notebookId) {
      router.push(`/notes?notebook=${notebookId}`);
      return;
    }
    if (openingNotebook) return;
    setOpeningNotebook(true);
    try {
      const result = await openBookNotebookAction({ bookId: book.id });
      if (!result.ok || !result.data) {
        toast.error("Could not open the notebook", { description: result.error });
        return;
      }
      setNotebookId(result.data.notebookId);
      router.push(`/notes?notebook=${result.data.notebookId}`);
    } catch {
      toast.error("Could not open the notebook", { description: "Check your connection and try again." });
    } finally {
      setOpeningNotebook(false);
    }
  }

  function togglePanel(tab?: PanelTab) {
    if (tab) {
      if (panelOpen && panelTab === tab) setPanelOpen(false);
      else {
        setPanelTab(tab);
        setPanelOpen(true);
      }
      return;
    }
    setPanelOpen((value) => !value);
  }

  const themeFilter =
    theme === "ink" ? "invert(0.92) hue-rotate(180deg)" : theme === "sepia" ? "sepia(0.26) saturate(0.92) brightness(0.97)" : undefined;

  const selectionLeft = selection ? clamp(selection.x, 150, typeof window !== "undefined" ? window.innerWidth - 150 : 150) : 0;
  const selectionTop = selection ? Math.max(64, selection.y - 64) : 0;

  return (
    <div
      className="reading-theme flex h-svh flex-col overflow-hidden"
      data-reader-theme={theme}
      style={{ backgroundColor: "var(--reader-bg)", color: "var(--reader-text)" }}
    >
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-[var(--reader-border)] bg-[var(--reader-surface)] px-2 text-[var(--reader-text)] sm:gap-1.5 sm:px-3">
        <Button asChild variant="ghost" size="icon-sm" className="text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10">
          <Link href={`/books/${book.id}`} aria-label="Back to book details" title="Back to book details">
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
          onClick={() => togglePanel()}
          aria-label={panelOpen ? "Hide reader panel" : "Show reader panel"}
          aria-expanded={panelOpen}
          title="Pages, contents, search and annotations"
        >
          <PanelLeft aria-hidden="true" />
        </Button>

        <div className="mx-1 min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold leading-tight">{book.title}</p>
          {book.author ? <p className="hidden truncate text-[11px] opacity-70 sm:block">{book.author}</p> : null}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
            onClick={() => togglePanel("search")}
            aria-label="Search inside this book"
            title="Search inside this book"
            aria-pressed={panelOpen && panelTab === "search"}
          >
            <Highlighter className="hidden" aria-hidden="true" />
            <NotebookPen className="hidden" aria-hidden="true" />
            <PanelLeft className="hidden" aria-hidden="true" />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
            onClick={openBookmarkDialog}
            aria-label="Add bookmark on this page"
            title="Bookmark this page (B)"
          >
            <BookmarkPlus aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
            onClick={() => togglePanel("notes")}
            aria-label="Open annotations"
            title="Bookmarks, highlights and notes"
          >
            <Bookmark className="hidden" aria-hidden="true" />
            <StickyNote aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className={[
              "hidden text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10 sm:inline-flex",
              annotationMode ? "bg-primary/20 text-primary" : "",
            ].join(" ")}
            onClick={() => {
              setAnnotationMode((value) => !value);
              setComposer(null);
              setActiveAnnotationId(null);
              if (!annotationMode && !panelOpen) setPanelOpen(false);
            }}
            aria-label={annotationMode ? "Turn off margin note tool" : "Add a margin note"}
            aria-pressed={annotationMode}
            title="Margin note tool: click a page to place a note"
          >
            <StickyNote aria-hidden="true" />
            <Plus className="hidden" aria-hidden="true" />
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10 md:inline-flex"
            onClick={() => void openNotebook()}
            aria-label="Open this book's notebook"
            title="Open this book's notebook"
            disabled={openingNotebook}
          >
            <NotebookPen aria-hidden="true" />
          </Button>

          <div className="mx-0.5 hidden h-6 w-px bg-[var(--reader-border)] sm:block" aria-hidden="true" />

          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10 sm:inline-flex"
            onClick={zoomOut}
            aria-label="Zoom out"
            title="Zoom out (-)"
          >
            <Minus aria-hidden="true" />
          </Button>
          <span className="hidden w-11 text-center text-xs tabular-nums opacity-80 sm:inline">{Math.round(zoom * 100)}%</span>
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10 sm:inline-flex"
            onClick={zoomIn}
            aria-label="Zoom in"
            title="Zoom in (+)"
          >
            <Plus aria-hidden="true" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="gap-1 px-2 text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
                aria-label="Reading background"
                title="Reading background"
              >
                <Palette aria-hidden="true" />
                <span className="hidden lg:inline">{READING_THEMES.find((item) => item.value === theme)?.label ?? "Paper"}</span>
                <ChevronDown aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {READING_THEMES.map((item) => (
                <DropdownMenuItem key={item.value} onSelect={() => changeTheme(item.value)}>
                  <span className="size-4 rounded-full border border-black/20" style={{ backgroundColor: item.swatch }} aria-hidden="true" />
                  <span className="flex-1">
                    <span className="block">{item.label}</span>
                  </span>
                  {theme === item.value ? <Check className="text-primary" aria-hidden="true" /> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {panelOpen ? (
          <>
            <button
              type="button"
              className="absolute inset-0 z-30 bg-black/50 lg:hidden"
              onClick={() => setPanelOpen(false)}
              aria-label="Close reader panel"
            />
            <ReaderPanel tab={panelTab} onTabChange={setPanelTab} onClose={() => setPanelOpen(false)}>
              {pdfDoc ? (
                <ReaderPanelContent
                  tab={panelTab}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNumber}
                  onGoToPage={goToPage}
                  bookmarks={bookmarks}
                  highlights={highlights}
                  annotations={annotations}
                  onDeleteBookmark={(id) => void removeBookmark(id)}
                  onDeleteHighlight={(id) => void removeHighlight(id)}
                  onDeleteAnnotation={(id) => void removeAnnotation(id)}
                />
              ) : (
                <p className="px-2 py-4 text-xs opacity-70">The panel is ready when the book finishes loading.</p>
              )}
            </ReaderPanel>
          </>
        ) : null}

        <div ref={scrollContainerRef} className="relative min-w-0 flex-1 overflow-auto">
          {status === "loading" ? (
            <div className="grid h-full min-h-72 place-items-center px-6 text-center" role="status" aria-live="polite">
              <div>
                <Loader2 className="mx-auto size-7 animate-spin text-primary" aria-hidden="true" />
                <p className="mt-3 text-sm opacity-80">Opening your book securely…</p>
              </div>
            </div>
          ) : null}

          {status === "error" ? (
            <div className="grid h-full min-h-72 place-items-center px-6 text-center">
              <div className="max-w-md rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-6">
                <h1 className="font-display text-2xl font-semibold">This book could not be opened</h1>
                <p className="mt-2 text-sm leading-relaxed opacity-75">
                  The secure link may have expired, or your connection dropped. Reload to get a fresh private link.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Button onClick={() => router.refresh()}>Reload</Button>
                  <Button asChild variant="outline">
                    <Link href={`/books/${book.id}`}>Back to book details</Link>
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {status === "ready" ? (
            <div className="flex min-h-full justify-center px-2 py-4 sm:px-6 sm:py-6">
              <div className="relative h-fit">
                <div
                  ref={pageWrapperRef}
                  className="pdf-page-shadow relative select-text overflow-hidden rounded-sm bg-white"
                  onMouseUp={handleSelectionEnd}
                  onTouchEnd={handleSelectionEnd}
                >
                  <canvas ref={canvasRef} className="block" role="img" aria-label={`Page ${pageNumber} of ${numPages}`} style={{ filter: themeFilter }} />

                  <div ref={textLayerRef} className="pdf-text-layer" aria-hidden="true" />

                  {/* Saved highlights and underlines */}
                  <div className="pointer-events-none absolute inset-0 z-[3]" aria-hidden="true">
                    {pageHighlights.map((highlight) =>
                      highlight.rects.map((rect, index) => {
                        const palette = HIGHLIGHT_COLORS[highlight.color as HighlightColor] ?? HIGHLIGHT_COLORS.amber;
                        return (
                          <div
                            key={`${highlight.id}-${index}`}
                            className="absolute rounded-[1px]"
                            style={{
                              ...rectToPercentStyle(rect),
                              backgroundColor: highlight.kind === "highlight" ? palette.fill : "transparent",
                              borderBottom: highlight.kind === "underline" ? `2px solid ${palette.underline}` : undefined,
                            }}
                          />
                        );
                      }),
                    )}
                  </div>

                  {/* Margin note pins */}
                  {pageAnnotations.map((annotation) => {
                    const palette = HIGHLIGHT_COLORS[annotation.color as HighlightColor] ?? HIGHLIGHT_COLORS.amber;
                    return (
                      <button
                        key={annotation.id}
                        type="button"
                        onClick={() => {
                          setComposer(null);
                          setActiveAnnotationId((current) => (current === annotation.id ? null : annotation.id));
                        }}
                        aria-label={`Margin note on page ${annotation.page_number}`}
                        className="absolute z-[6] grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-black/20 shadow-md outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/70"
                        style={{ left: `${annotation.position.x * 100}%`, top: `${annotation.position.y * 100}%`, backgroundColor: palette.swatch }}
                      >
                        <StickyNote className="size-3.5 text-black/75" aria-hidden="true" />
                      </button>
                    );
                  })}

                  {/* Click layer for placing a note */}
                  {annotationMode ? (
                    <div
                      role="button"
                      tabIndex={-1}
                      aria-label="Click to place a margin note"
                      onClick={handlePageClick}
                      className="absolute inset-0 z-[5] cursor-crosshair bg-primary/5"
                    />
                  ) : null}

                  {/* Active margin note popup */}
                  {activeAnnotation ? (
                    <div
                      className="absolute z-[12] w-64 max-w-[80%] rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-2xl"
                      style={{
                        left: `${clamp(activeAnnotation.position.x * 100, 2, 78)}%`,
                        top: `${clamp(activeAnnotation.position.y * 100, 2, 70)}%`,
                      }}
                    >
                      <p className="whitespace-pre-line text-sm leading-relaxed">{activeAnnotation.content}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground">{titleCaseColor(activeAnnotation.color)} · Page {activeAnnotation.page_number}</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => void removeAnnotation(activeAnnotation.id)}
                            className="rounded-md px-2 py-1 text-xs font-medium text-destructive-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 dark:text-[#f08a7e]"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveAnnotationId(null)}
                            aria-label="Close margin note"
                            className="grid size-7 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                          >
                            <X className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* New margin note composer */}
                  {composer ? (
                    <div
                      className="absolute z-[13] w-64 max-w-[85%] rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-2xl"
                      style={{
                        left: `${clamp(composer.x * 100, 2, 78)}%`,
                        top: `${clamp(composer.y * 100, 2, 62)}%`,
                      }}
                    >
                      <Label htmlFor="reader-annotation" className="mb-1.5 text-xs">
                        Margin note · page {pageNumber}
                      </Label>
                      <Textarea
                        id="reader-annotation"
                        rows={3}
                        autoFocus
                        value={composerText}
                        onChange={(event) => setComposerText(event.target.value)}
                        placeholder="What do you want to remember?"
                        disabled={savingAnnotation}
                        className="min-h-16 text-sm"
                        maxLength={5000}
                      />
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex gap-1.5" role="group" aria-label="Note color">
                          {HIGHLIGHT_COLOR_KEYS.map((key) => (
                            <button
                              key={key}
                              type="button"
                              title={HIGHLIGHT_COLORS[key].label}
                              aria-label={`${HIGHLIGHT_COLORS[key].label} note`}
                              aria-pressed={composerColor === key}
                              onClick={() => setComposerColor(key)}
                              className="size-4 rounded-full border border-black/20 aria-pressed:ring-2 aria-pressed:ring-primary/50"
                              style={{ backgroundColor: HIGHLIGHT_COLORS[key].swatch }}
                            />
                          ))}
                        </div>
                        <div className="flex gap-1">
                          <Button type="button" variant="ghost" size="sm" onClick={() => setComposer(null)} disabled={savingAnnotation}>
                            Cancel
                          </Button>
                          <Button type="button" size="sm" onClick={() => void saveAnnotation()} loading={savingAnnotation}>
                            Save
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                {pageRendering ? (
                  <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-white" role="status">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    Drawing page
                  </div>
                ) : null}

                <div className="mt-3 flex justify-center">
                  <p className="text-[11px] opacity-60">Select text to highlight. Press B to bookmark. Use ← → to turn pages.</p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Bottom navigation */}
      <footer className="flex h-14 shrink-0 items-center justify-center gap-2 border-t border-[var(--reader-border)] bg-[var(--reader-surface)] px-3 sm:gap-3">
        <Button
          variant="outline"
          size="sm"
          className="border-[var(--reader-border)] bg-transparent text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
          onClick={() => goToPage(pageNumber - 1)}
          disabled={status !== "ready" || pageNumber <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft aria-hidden="true" />
          <span className="hidden sm:inline">Previous</span>
        </Button>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = Number.parseInt(jumpPage ?? "", 10);
            if (Number.isFinite(parsed)) goToPage(parsed);
            setJumpPage(null);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="reader-page-input" className="text-xs opacity-75">
            Page
          </label>
          <Input
            id="reader-page-input"
            inputMode="numeric"
            value={jumpPage ?? String(pageNumber)}
            onChange={(event) => setJumpPage(event.target.value.replace(/[^\d]/g, "").slice(0, 6))}
            onFocus={() => setJumpPage(String(pageNumber))}
            onBlur={() => setJumpPage(null)}
            aria-label="Go to page"
            disabled={status !== "ready"}
            className="h-8 w-14 border-[var(--reader-border)] bg-transparent px-2 text-center text-sm text-current"
          />
          <span className="text-xs tabular-nums opacity-75">of {numPages || book.page_count}</span>
        </form>
        <Button
          variant="outline"
          size="sm"
          className="border-[var(--reader-border)] bg-transparent text-current hover:bg-black/10 hover:text-current dark:hover:bg-white/10"
          onClick={() => goToPage(pageNumber + 1)}
          disabled={status !== "ready" || pageNumber >= numPages}
          aria-label="Next page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight aria-hidden="true" />
        </Button>
        {activeBookmarkCount > 0 ? (
          <span className="ml-1 hidden items-center gap-1 text-[11px] opacity-70 md:inline-flex">
            <Bookmark className="size-3 fill-current" aria-hidden="true" />
            {activeBookmarkCount}
          </span>
        ) : null}
      </footer>

      {/* Text selection toolbar */}
      {selection ? (
        <div
          role="toolbar"
          aria-label="Save selection"
          className="fixed z-[60] flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-1.5 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-2xl"
          style={{ left: selectionLeft, top: selectionTop, transform: "translateX(-50%)" }}
        >
          <div className="flex rounded-md border border-border p-0.5" role="group" aria-label="Mark style">
            <button
              type="button"
              onClick={() => setSelectionKind("highlight")}
              aria-pressed={selectionKind === "highlight"}
              className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-xs font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 aria-pressed:bg-primary/15 aria-pressed:text-primary"
            >
              <Highlighter className="size-3.5" aria-hidden="true" />
              Highlight
            </button>
            <button
              type="button"
              onClick={() => setSelectionKind("underline")}
              aria-pressed={selectionKind === "underline"}
              className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-xs font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 aria-pressed:bg-primary/15 aria-pressed:text-primary"
            >
              <Underline className="size-3.5" aria-hidden="true" />
              Underline
            </button>
          </div>

          <div className="flex items-center gap-1.5 px-1" role="group" aria-label="Highlight color">
            {HIGHLIGHT_COLOR_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                title={`Save as ${HIGHLIGHT_COLORS[key].label.toLowerCase()}`}
                aria-label={`Save ${selectionKind} in ${HIGHLIGHT_COLORS[key].label}`}
                disabled={savingHighlight}
                onClick={() => void saveHighlight(key)}
                className="size-6 rounded-full border-2 border-black/15 outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
                style={{ backgroundColor: HIGHLIGHT_COLORS[key].swatch }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSelectionNoteOpen((value) => !value)}
            aria-pressed={selectionNoteOpen}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 aria-pressed:bg-primary/15 aria-pressed:text-primary"
          >
            <StickyNote className="size-3.5" aria-hidden="true" />
            Note
          </button>

          <button
            type="button"
            onClick={clearSelection}
            aria-label="Cancel selection"
            className="grid size-7 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>

          {selectionNoteOpen ? (
            <div className="flex w-full items-center gap-2 border-t border-border pt-2">
              <Textarea
                rows={1}
                value={selectionNote}
                onChange={(event) => setSelectionNote(event.target.value)}
                placeholder="Add a note to this passage, then pick a color."
                aria-label="Note for this highlight"
                maxLength={5000}
                disabled={savingHighlight}
                className="min-h-8 flex-1 py-1.5 text-xs"
              />
            </div>
          ) : null}
          {savingHighlight ? (
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground" role="status">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Saving…
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Bookmark dialog */}
      <Dialog open={bookmarkOpen} onOpenChange={(open) => (!savingBookmark ? setBookmarkOpen(open) : undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Bookmark page {pageNumber}</DialogTitle>
            <DialogDescription>Give this bookmark a label so you can find it later in your bookmarks list.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveBookmark();
            }}
            className="grid gap-4"
          >
            <div className="grid gap-2">
              <Label htmlFor="bookmark-label">Label</Label>
              <Input
                id="bookmark-label"
                value={bookmarkLabel}
                onChange={(event) => setBookmarkLabel(event.target.value)}
                maxLength={120}
                disabled={savingBookmark}
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label>Color</Label>
              <div className="flex gap-2" role="group" aria-label="Bookmark color">
                {HIGHLIGHT_COLOR_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    title={HIGHLIGHT_COLORS[key].label}
                    aria-label={`${HIGHLIGHT_COLORS[key].label} bookmark`}
                    aria-pressed={bookmarkColor === key}
                    onClick={() => setBookmarkColor(key)}
                    className="size-6 rounded-full border-2 border-black/15 outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/60 aria-pressed:ring-2 aria-pressed:ring-primary/50"
                    style={{ backgroundColor: HIGHLIGHT_COLORS[key].swatch }}
                  />
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBookmarkOpen(false)} disabled={savingBookmark}>
                Cancel
              </Button>
              <Button type="submit" loading={savingBookmark}>
                <BookmarkPlus aria-hidden="true" />
                {savingBookmark ? "Saving…" : "Save bookmark"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
