import type { NormalizedRect } from "@/types";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Convert a viewport rectangle (for example one line of a text selection) into
 * page-relative coordinates in the 0..1 range. Rects outside the page are clipped.
 */
export function normalizeClientRect(rect: Box, page: Box, minSize = 1): NormalizedRect | null {
  if (page.width <= 0 || page.height <= 0) return null;
  if (rect.width < minSize || rect.height < minSize) return null;

  const left = Math.max(rect.left, page.left);
  const top = Math.max(rect.top, page.top);
  const right = Math.min(rect.right, page.right);
  const bottom = Math.min(rect.bottom, page.bottom);
  if (right - left < minSize || bottom - top < minSize) return null;

  const x = clampUnit((left - page.left) / page.width);
  const y = clampUnit((top - page.top) / page.height);
  const w = clampUnit((right - left) / page.width);
  const h = clampUnit((bottom - top) / page.height);
  if (w <= 0 || h <= 0) return null;

  return { x: round(x), y: round(y), w: round(Math.min(w, 1 - x)), h: round(Math.min(h, 1 - y)) };
}

export function domRectsToNormalized(
  rects: ArrayLike<Box>,
  page: Box,
  options: { minSize?: number; maxRects?: number } = {},
): NormalizedRect[] {
  const minSize = options.minSize ?? 1;
  const maxRects = options.maxRects ?? 300;
  const result: NormalizedRect[] = [];

  for (let index = 0; index < rects.length; index += 1) {
    if (result.length >= maxRects) break;
    const normalized = normalizeClientRect(rects[index], page, minSize);
    if (!normalized) continue;

    // Skip duplicates produced by adjacent text spans.
    const duplicate = result.some(
      (item) =>
        Math.abs(item.x - normalized.x) < 0.002 &&
        Math.abs(item.y - normalized.y) < 0.002 &&
        Math.abs(item.w - normalized.w) < 0.002,
    );
    if (!duplicate) result.push(normalized);
  }

  return result;
}

/** Clamp untrusted rect data to valid page-relative values. */
export function sanitizeRects(rects: unknown, maxRects = 300): NormalizedRect[] {
  if (!Array.isArray(rects)) return [];
  const result: NormalizedRect[] = [];
  for (const raw of rects) {
    if (result.length >= maxRects) break;
    if (typeof raw !== "object" || raw === null) continue;
    const item = raw as Record<string, unknown>;
    const x = Number(item.x);
    const y = Number(item.y);
    const w = Number(item.w);
    const h = Number(item.h);
    if (![x, y, w, h].every(Number.isFinite)) continue;
    const nx = clampUnit(x);
    const ny = clampUnit(y);
    const nw = clampUnit(w);
    const nh = clampUnit(h);
    if (nw <= 0 || nh <= 0) continue;
    const cw = Math.min(nw, 1 - nx);
    const ch = Math.min(nh, 1 - ny);
    if (cw <= 0 || ch <= 0) continue;
    result.push({
      x: round(nx),
      y: round(ny),
      w: round(cw),
      h: round(ch),
    });
  }
  return result;
}

export function rectToPercentStyle(rect: NormalizedRect): {
  left: string;
  top: string;
  width: string;
  height: string;
} {
  return {
    left: `${rect.x * 100}%`,
    top: `${rect.y * 100}%`,
    width: `${rect.w * 100}%`,
    height: `${rect.h * 100}%`,
  };
}
