import { renderMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";

/** Render the sanitized Markdown subset. Raw HTML is escaped by renderMarkdown. */
export function MarkdownPreview({ content, className }: { content: string; className?: string }) {
  if (!content.trim()) {
    return <p className={cn("text-sm italic text-muted-foreground", className)}>Nothing to preview yet.</p>;
  }
  return (
    <div
      className={cn("markdown-body text-sm leading-relaxed text-foreground", className)}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
    />
  );
}
