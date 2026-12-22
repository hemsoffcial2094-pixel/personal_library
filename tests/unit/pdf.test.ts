import { describe, expect, it } from "vitest";
import { domRectsToNormalized, normalizeClientRect, rectToPercentStyle, sanitizeRects } from "@/lib/pdf/geometry";
import { escapeRegExp, findTextMatches, joinPdfText } from "@/lib/pdf/search";

const page = { left: 100, top: 50, right: 500, bottom: 650, width: 400, height: 600 };

describe("PDF highlight geometry", () => {
  it("normalizes a client rect to page-relative coordinates", () => {
    const rect = { left: 200, top: 150, right: 300, bottom: 170, width: 100, height: 20 };
    expect(normalizeClientRect(rect, page)).toEqual({ x: 0.25, y: 0.1667, w: 0.25, h: 0.0333 });
  });

  it("clips rects that cross the page edge", () => {
    const rect = { left: 450, top: 600, right: 600, bottom: 700, width: 150, height: 100 };
    expect(normalizeClientRect(rect, page)).toEqual({ x: 0.875, y: 0.9167, w: 0.125, h: 0.0833 });
  });

  it("returns null for tiny, empty or outside rects", () => {
    expect(normalizeClientRect({ left: 200, top: 200, right: 200.5, bottom: 201, width: 0.5, height: 1 }, page)).toBeNull();
    expect(normalizeClientRect({ left: 600, top: 700, right: 650, bottom: 720, width: 50, height: 20 }, page)).toBeNull();
    expect(normalizeClientRect({ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }, { ...page, width: 0 })).toBeNull();
  });

  it("turns DOM rect lists into unique normalized rects", () => {
    const rects = [
      { left: 200, top: 150, right: 300, bottom: 170, width: 100, height: 20 },
      { left: 200, top: 150, right: 300, bottom: 170, width: 100, height: 20 },
      { left: 200, top: 180, right: 320, bottom: 200, width: 120, height: 20 },
    ];
    const result = domRectsToNormalized(rects, page);
    expect(result).toHaveLength(2);
    expect(result[1].y).toBeGreaterThan(result[0].y);
  });

  it("clamps untrusted stored rect data", () => {
    expect(
      sanitizeRects([
        { x: 0.5, y: 0.5, w: 0.9, h: 0.9 },
        { x: -1, y: 2, w: 0.5, h: 0.5 },
        { x: 0.1, y: 0.1, w: 0, h: 0.1 },
        { x: "bad", y: 0, w: 0.1, h: 0.1 },
        null,
      ]),
    ).toEqual([{ x: 0.5, y: 0.5, w: 0.5, h: 0.5 }]);
    expect(sanitizeRects("not an array")).toEqual([]);
  });

  it("builds percent styles for overlay blocks", () => {
    expect(rectToPercentStyle({ x: 0.25, y: 0.5, w: 0.1, h: 0.2 })).toEqual({
      left: "25%",
      top: "50%",
      width: "10%",
      height: "20%",
    });
  });
});

describe("PDF text search", () => {
  it("joins PDF text items and normalizes whitespace", () => {
    expect(joinPdfText([{ str: "Hello" }, { str: "  world " }, { str: "" }])).toBe("Hello world");
  });

  it("finds case-insensitive matches with snippets", () => {
    const text = "The art of reading is the art of attention. Reading well takes time.";
    const matches = findTextMatches(text, "reading", 10);
    expect(matches).toHaveLength(2);
    expect(matches[0].index).toBe(11);
    expect(matches[0].snippet).toContain("art of reading");
  });

  it("returns no matches for short or empty queries", () => {
    expect(findTextMatches("some text", "a")).toEqual([]);
    expect(findTextMatches("", "reading")).toEqual([]);
  });

  it("treats regex characters as literal text", () => {
    expect(findTextMatches("price is $5.00 (today)", "$5.00 (today)")).toHaveLength(1);
    expect(escapeRegExp("a.b*c")).toBe("a\\.b\\*c");
  });

  it("respects the match limit", () => {
    const text = "word ".repeat(100);
    expect(findTextMatches(text, "word", 5)).toHaveLength(5);
  });
});
