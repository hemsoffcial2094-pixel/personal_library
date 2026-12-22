"use client";

import { Fragment, isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileText, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError, FieldHint, Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BookCover } from "@/components/books/book-cover";
import {
  BOOK_COVER_COLOR_KEYS,
  COVER_COLORS,
  GENRE_SUGGESTIONS,
  type BookCoverColor,
} from "@/lib/constants";
import { formatFileSize } from "@/lib/format";
import { createClient } from "@/server/supabase/client";
import { commitBookAction } from "@/server/actions/books";
import { BOOKS_BUCKET, COVERS_BUCKET } from "@/lib/storage";

const uploadFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(300, "Title is too long."),
  author: z.string().trim().max(200, "Author name is too long."),
  description: z.string().trim().max(4000, "Description is too long."),
  genre: z.string().trim().max(80, "Genre is too long."),
  publishedYear: z
    .number()
    .int("Use a whole year.")
    .min(1, "Enter a year after 1 AD.")
    .max(2100, "Enter a valid year.")
    .nullable(),
  coverColor: z.enum(BOOK_COVER_COLOR_KEYS),
  collectionId: z.string(),
});
type UploadFormValues = z.infer<typeof uploadFormSchema>;

interface PdfInfo {
  pageCount: number;
  coverBlob: Blob | null;
}

function suggestTitle(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

async function analyzePdf(file: File): Promise<PdfInfo> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({
    data,
    cMapUrl: "/pdfjs/cmaps/",
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
  });
  const pdf = await loadingTask.promise;
  try {
    const pageCount = pdf.numPages;
    if (pageCount < 1) throw new Error("empty-pdf");
    let coverBlob: Blob | null = null;
    try {
      const page = await pdf.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = 420 / baseViewport.width;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = canvas.getContext("2d");
      if (context) {
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        coverBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
      }
    } catch {
      // The cover is optional. The PDF can still be uploaded with a designed fallback cover.
      coverBlob = null;
    }
    return { pageCount, coverBlob };
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

interface UploadUrlResponse {
  ok: boolean;
  error?: string;
  data?: {
    bookId: string;
    pdf: { path: string; token: string };
    cover: { path: string; token: string } | null;
    maxUploadBytes: number;
  };
}

export function UploadDialog({
  collections,
  maxUploadMb,
  trigger,
  triggerVariant = "default",
  triggerSize = "default",
  triggerClassName,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  hideTrigger = false,
}: {
  collections: { id: string; name: string }[];
  maxUploadMb: number;
  trigger?: ReactNode;
  triggerVariant?: ButtonProps["variant"];
  triggerSize?: ButtonProps["size"];
  triggerClassName?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  function setOpen(next: boolean) {
    if (openProp !== undefined) onOpenChangeProp?.(next);
    else setInternalOpen(next);
  }
  const [file, setFile] = useState<File | null>(null);
  const [pdfInfo, setPdfInfo] = useState<PdfInfo | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadFormSchema),
    defaultValues: {
      title: "",
      author: "",
      description: "",
      genre: "",
      publishedYear: null,
      coverColor: "umber",
      collectionId: "none",
    },
  });

  const watchedTitle = watch("title");
  const watchedAuthor = watch("author");
  const watchedColor = watch("coverColor");

  function clearPreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  }

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  function resetAll() {
    reset();
    setFile(null);
    setPdfInfo(null);
    setAnalyzing(false);
    setFileError(null);
    setPending(false);
    setProgress(0);
    setStage("");
    clearPreview();
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    if (!next) resetAll();
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFileError(null);
    setPdfInfo(null);
    setFile(null);
    clearPreview();
    if (!selected) return;

    if (!selected.name.toLowerCase().endsWith(".pdf")) {
      setFileError("Choose a PDF file. Other formats are not supported.");
      event.target.value = "";
      return;
    }
    if (selected.size === 0) {
      setFileError("This file is empty.");
      event.target.value = "";
      return;
    }
    if (selected.size > maxUploadMb * 1024 * 1024) {
      setFileError(`This PDF is larger than the ${maxUploadMb} MB upload limit.`);
      event.target.value = "";
      return;
    }

    setFile(selected);
    setAnalyzing(true);
    try {
      const info = await analyzePdf(selected);
      setPdfInfo(info);
      if (info.coverBlob) {
        const url = URL.createObjectURL(info.coverBlob);
        previewUrlRef.current = url;
        setPreviewUrl(url);
      }
      if (!watch("title").trim()) {
        setValue("title", suggestTitle(selected.name), { shouldValidate: true, shouldDirty: true });
      }
    } catch {
      setFile(null);
      setFileError("This PDF could not be read. It may be damaged or password-protected.");
      event.target.value = "";
    } finally {
      setAnalyzing(false);
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!file || !pdfInfo) {
      setFileError("Choose a readable PDF file first.");
      return;
    }

    setPending(true);
    setStage("Preparing a secure upload…");
    setProgress(10);
    try {
      const urlResponse = await fetch("/api/books/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          fileSize: file.size,
          includeCover: Boolean(pdfInfo.coverBlob),
        }),
      });
      const urlPayload = (await urlResponse.json().catch(() => null)) as UploadUrlResponse | null;
      if (!urlResponse.ok || !urlPayload?.ok || !urlPayload.data) {
        throw new Error(urlPayload?.error ?? "Could not prepare the upload. Try again.");
      }
      const upload = urlPayload.data;

      setStage("Uploading your PDF directly and securely…");
      setProgress(30);
      const supabase = createClient();
      const { error: pdfError } = await supabase.storage
        .from(BOOKS_BUCKET)
        .uploadToSignedUrl(upload.pdf.path, upload.pdf.token, file, {
          contentType: "application/pdf",
          cacheControl: "3600",
        });
      if (pdfError) {
        throw new Error("The PDF upload did not finish. Check your connection and try again.");
      }
      setProgress(70);

      let coverPath: string | null = null;
      if (upload.cover && pdfInfo.coverBlob) {
        setStage("Uploading the cover…");
        const { error: coverError } = await supabase.storage
          .from(COVERS_BUCKET)
          .uploadToSignedUrl(upload.cover.path, upload.cover.token, pdfInfo.coverBlob, {
            contentType: "image/jpeg",
            cacheControl: "3600",
          });
        if (!coverError) coverPath = upload.cover.path;
        setProgress(85);
      }

      setStage("Saving the book to your library…");
      const result = await commitBookAction({
        id: upload.bookId,
        title: values.title,
        author: values.author,
        description: values.description,
        genre: values.genre,
        publishedYear: values.publishedYear,
        coverColor: values.coverColor,
        pageCount: pdfInfo.pageCount,
        fileSize: file.size,
        storagePath: upload.pdf.path,
        coverPath,
        collectionId: values.collectionId === "none" ? null : values.collectionId,
      });
      if (!result.ok || !result.data) {
        throw new Error(result.error ?? "Could not save this book. Try again.");
      }

      setProgress(100);
      setStage("Added to your library.");
      toast.success("Book added to your library.", {
        description: `${values.title} is ready to read.`,
      });
      const bookId = result.data.bookId;
      setPending(false);
      setOpen(false);
      resetAll();
      router.push(`/books/${bookId}`);
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "The upload failed. Try again.";
      setStage("");
      setProgress(0);
      setPending(false);
      toast.error("Upload failed", { description: message });
    }
  });

  const previewBook = {
    title: watchedTitle || "Your book title",
    author: watchedAuthor || "Author",
    cover_color: (watchedColor as BookCoverColor) ?? "umber",
    cover_url: previewUrl,
  };

  // asChild needs one element. Fragments and strings go inside a Button instead.
  const customTrigger = isValidElement(trigger) && trigger.type !== Fragment ? trigger : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {hideTrigger ? null : (
        <DialogTrigger asChild>
          {customTrigger ?? (
            <Button variant={triggerVariant} size={triggerSize} className={triggerClassName}>
              {trigger ?? (
                <>
                  <Upload aria-hidden="true" />
                  Upload PDF
                </>
              )}
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Upload a PDF book</DialogTitle>
          <DialogDescription>
            Your PDF stays in a private bucket. Files go directly to storage and every link is short-lived.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="grid content-start gap-4">
              <div className="grid gap-2">
                <Label htmlFor="upload-file">PDF file</Label>
                <Input
                  ref={fileInputRef}
                  id="upload-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                  disabled={pending || analyzing}
                  aria-invalid={Boolean(fileError) || undefined}
                  aria-describedby={fileError ? "upload-file-error" : "upload-file-hint"}
                  className="h-auto py-2 file:text-foreground"
                />
                {fileError ? (
                  <FieldError id="upload-file-error" message={fileError} />
                ) : (
                  <FieldHint id="upload-file-hint">
                    PDF only, up to {maxUploadMb} MB. The first page becomes the cover when possible.
                  </FieldHint>
                )}
                {analyzing ? (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    Reading page count and cover…
                  </p>
                ) : null}
                {file && pdfInfo ? (
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-foreground">{file.name}</span>
                    <span className="shrink-0">{formatFileSize(file.size)}</span>
                    <span className="shrink-0">· {pdfInfo.pageCount} pages</span>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2 sm:col-span-2">
                  <Label htmlFor="book-title">Title</Label>
                  <Input
                    id="book-title"
                    autoComplete="off"
                    disabled={pending}
                    aria-invalid={Boolean(errors.title) || undefined}
                    {...register("title")}
                  />
                  <FieldError message={errors.title?.message} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="book-author">Author</Label>
                  <Input
                    id="book-author"
                    autoComplete="off"
                    disabled={pending}
                    aria-invalid={Boolean(errors.author) || undefined}
                    {...register("author")}
                  />
                  <FieldError message={errors.author?.message} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="book-year">Published year</Label>
                  <Input
                    id="book-year"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={2100}
                    placeholder="Optional"
                    disabled={pending}
                    aria-invalid={Boolean(errors.publishedYear) || undefined}
                    {...register("publishedYear", {
                      setValueAs: (value) => (value === "" || value === null ? null : Number(value)),
                    })}
                  />
                  <FieldError message={errors.publishedYear?.message} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="book-genre">Genre</Label>
                  <Input
                    id="book-genre"
                    list="genre-suggestions"
                    autoComplete="off"
                    placeholder="e.g. Philosophy"
                    disabled={pending}
                    aria-invalid={Boolean(errors.genre) || undefined}
                    {...register("genre")}
                  />
                  <datalist id="genre-suggestions">
                    {GENRE_SUGGESTIONS.map((genre) => (
                      <option key={genre} value={genre} />
                    ))}
                  </datalist>
                  <FieldError message={errors.genre?.message} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="book-collection">Collection</Label>
                  <Select
                    value={watch("collectionId")}
                    onValueChange={(value) => setValue("collectionId", value)}
                    disabled={pending}
                  >
                    <SelectTrigger id="book-collection">
                      <SelectValue placeholder="No collection" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No collection</SelectItem>
                      {collections.map((collection) => (
                        <SelectItem key={collection.id} value={collection.id}>
                          {collection.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2 sm:col-span-2">
                  <Label htmlFor="book-description">Description</Label>
                  <Textarea
                    id="book-description"
                    rows={2}
                    placeholder="Optional notes about this edition or why you saved it."
                    disabled={pending}
                    aria-invalid={Boolean(errors.description) || undefined}
                    {...register("description")}
                  />
                  <FieldError message={errors.description?.message} />
                </div>
              </div>
            </div>

            <div className="mx-auto grid w-36 content-start gap-3 sm:w-40">
              <BookCover book={previewBook} size="md" />
              <div>
                <p className="mb-2 text-center text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Cover color
                </p>
                <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Cover color">
                  {BOOK_COVER_COLOR_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      title={COVER_COLORS[key].label}
                      aria-label={`${COVER_COLORS[key].label} cover`}
                      aria-pressed={watchedColor === key}
                      disabled={pending}
                      onClick={() => setValue("coverColor", key, { shouldDirty: true })}
                      className="size-6 rounded-full border-2 transition-transform hover:scale-110 disabled:opacity-50 aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/30"
                      style={{ backgroundColor: COVER_COLORS[key].base, borderColor: COVER_COLORS[key].accent }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {pending ? (
            <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3" role="status" aria-live="polite">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
                  <span className="truncate">{stage || "Working…"}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} aria-label="Upload progress" />
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || analyzing || !file || !pdfInfo}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
              {pending ? "Uploading…" : "Add to library"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
