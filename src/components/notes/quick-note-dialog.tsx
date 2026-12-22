"use client";

import { Fragment, isValidElement, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { NotebookPen } from "lucide-react";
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
import { createQuickNoteAction } from "@/server/actions/notes";

const quickNoteFormSchema = z.object({
  title: z.string().trim().min(1, "Give this note a title.").max(300, "Title is too long."),
  content: z.string().max(100000, "Note is too long."),
  tagsInput: z.string().max(600, "Tags are too long."),
});
type QuickNoteFormValues = z.infer<typeof quickNoteFormSchema>;

export function QuickNoteDialog({
  notebookId,
  trigger,
  triggerVariant = "warm",
  triggerSize = "default",
  triggerClassName,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  hideTrigger = false,
}: {
  notebookId: string;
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
  const [pending, setPending] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<QuickNoteFormValues>({
    resolver: zodResolver(quickNoteFormSchema),
    defaultValues: { title: "", content: "", tagsInput: "" },
  });

  function handleOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    if (!next) reset();
  }

  const onSubmit = handleSubmit(async (values) => {
    setPending(true);
    try {
      const result = await createQuickNoteAction({
        notebookId,
        title: values.title,
        content: values.content,
        tagsInput: values.tagsInput,
      });
      if (!result.ok || !result.data) {
        toast.error("Could not save your note", { description: result.error ?? "Try again." });
        return;
      }
      toast.success("Note saved to your research notebook.");
      const noteId = result.data.noteId;
      setPending(false);
      setOpen(false);
      reset();
      router.push(`/notes?note=${noteId}`);
      router.refresh();
    } catch {
      toast.error("Could not save your note", { description: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  });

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
                  <NotebookPen aria-hidden="true" />
                  Quick note
                </>
              )}
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Capture a quick note</DialogTitle>
          <DialogDescription>
            It goes into your Research Notebook. You can add tags, book references and formatting later.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="quick-note-title">Title</Label>
            <Input
              id="quick-note-title"
              placeholder="A thought worth keeping"
              autoComplete="off"
              disabled={pending}
              aria-invalid={Boolean(errors.title) || undefined}
              {...register("title")}
            />
            <FieldError message={errors.title?.message} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="quick-note-content">Note</Label>
            <Textarea
              id="quick-note-content"
              rows={5}
              placeholder="Write freely. Markdown like **bold**, lists and > quotes works here."
              disabled={pending}
              aria-invalid={Boolean(errors.content) || undefined}
              {...register("content")}
            />
            <FieldError message={errors.content?.message} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="quick-note-tags">Tags</Label>
            <Input
              id="quick-note-tags"
              placeholder="ideas, to-revisit, chapter-one"
              autoComplete="off"
              disabled={pending}
              aria-invalid={Boolean(errors.tagsInput) || undefined}
              {...register("tagsInput")}
            />
            <FieldHint>Separate tags with commas.</FieldHint>
            <FieldError message={errors.tagsInput?.message} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending} loading={pending}>
              {pending ? "Saving…" : "Save note"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
