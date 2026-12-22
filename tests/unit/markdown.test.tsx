import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderMarkdown } from "@/lib/markdown";
import { MarkdownPreview } from "@/components/shared/markdown-preview";

describe("renderMarkdown", () => {
  it("renders headings, emphasis, lists, quotes and code", () => {
    const html = renderMarkdown("# Title\n\n## Section\n\nSome **bold** and *italic* text.\n\n- one\n- two\n\n> quoted line\n\n`inline`\n\n```\ncode block\n```");
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<h2>Section</h2>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<li>one</li>");
    expect(html).toContain("<blockquote>");
    expect(html).toContain("<code>inline</code>");
    expect(html).toContain("<pre>");
  });

  it("escapes raw HTML and dangerous links", () => {
    const html = renderMarkdown('<script>alert("xss")</script>\n\n[click](javascript:alert(1))\n\n<img src=x onerror=alert(1)>');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("href=\"javascript:");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("[click](javascript:alert(1))");
  });

  it("renders safe links with external rel attributes", () => {
    const html = renderMarkdown("[Example](https://example.com/page)");
    expect(html).toContain('href="https://example.com/page"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });
});

describe("MarkdownPreview", () => {
  it("shows a friendly message when the content is empty", () => {
    render(<MarkdownPreview content="   " />);
    expect(screen.getByText("Nothing to preview yet.")).toBeInTheDocument();
  });

  it("renders markdown content into a styled container", () => {
    const { container } = render(<MarkdownPreview content={"## Notes\n\nA **useful** idea."} />);
    expect(container.querySelector(".markdown-body")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Notes" })).toBeInTheDocument();
    expect(screen.getByText("useful").tagName).toBe("STRONG");
  });
});
