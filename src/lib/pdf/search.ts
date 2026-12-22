export interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
}

export interface TextMatch {
  index: number;
  length: number;
  snippet: string;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** PDF.js text items are separate spans; join them with spaces and normalise whitespace. */
export function joinPdfText(items: PdfTextItemLike[]): string {
  return items
    .map((item) => item.str ?? "")
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findTextMatches(text: string, query: string, limit = 50): TextMatch[] {
  const needle = query.replace(/\s+/g, " ").trim();
  if (needle.length < 2 || !text) return [];
  const pattern = new RegExp(escapeRegExp(needle), "gi");
  const matches: TextMatch[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null && matches.length < limit) {
    const start = match.index;
    const end = start + match[0].length;
    const snippetStart = Math.max(0, start - 42);
    const snippetEnd = Math.min(text.length, end + 56);
    const prefix = snippetStart > 0 ? "…" : "";
    const suffix = snippetEnd < text.length ? "…" : "";
    matches.push({
      index: start,
      length: match[0].length,
      snippet: `${prefix}${text.slice(snippetStart, snippetEnd).trim()}${suffix}`,
    });
    if (match[0].length === 0) pattern.lastIndex += 1;
  }
  return matches;
}
