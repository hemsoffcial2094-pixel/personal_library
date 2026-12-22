import { expect, test } from "@playwright/test";

/**
 * Release-readiness checks that do not need Supabase credentials:
 * private indexing controls, security headers, API error shape/request ids,
 * protected redirects and responsive public pages.
 */

test.describe("search engine privacy", () => {
  test("robots.txt disallows all crawling", async ({ request }) => {
    const response = await request.get("/robots.txt");
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toMatch(/User-Agent: \*/i);
    expect(body).toMatch(/Disallow: \//i);
  });

  test("pages send noindex metadata and X-Robots-Tag header", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
  });
});

test.describe("metadata and social cards", () => {
  test("landing page has title, description and Open Graph tags", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/LIBRARY/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /LIBRARY/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
    const iconHref = await page.locator('link[rel="icon"]').first().getAttribute("href");
    expect(iconHref).toBeTruthy();
  });

  test("favicon SVG is served", async ({ request }) => {
    const response = await request.get("/icon.svg");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/svg/);
  });
});

test.describe("security headers and API error shape", () => {
  test("landing page sends the core security headers", async ({ page }) => {
    const response = await page.goto("/");
    const headers = response?.headers() ?? {};
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-robots-tag"]).toContain("noindex");
  });

  test("unauthenticated API request returns structured 401 with matching request id", async ({ request }) => {
    const response = await request.get("/api/export");
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, code: "unauthenticated" });
    expect(typeof body.requestId).toBe("string");
    expect(body.error).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/select |from |stack|postgres/i);
    expect(response.headers()["x-request-id"]).toBeTruthy();
  });

  test("cross-site mutating request is rejected before auth", async ({ request }) => {
    const response = await request.post("/api/books/upload-url", {
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      data: { fileName: "a.pdf", fileSize: 10, includeCover: false },
    });
    expect(response.status()).toBe(403);
    const body = await response.json();
    expect(body.code).toBe("bad_origin");
  });

  test("malformed JSON is rejected on upload-url without leaking internals", async ({ request }) => {
    const response = await request.post("/api/books/upload-url", {
      headers: { "Content-Type": "application/json" },
      data: "{not json",
    });
    expect([400, 401]).toContain(response.status());
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/stack|postgres|SyntaxError/i);
  });
});

test.describe("protected redirects", () => {
  test("/books redirects to login", async ({ page }) => {
    await page.goto("/books");
    // Without Supabase the app explains configuration; with Supabase it keeps the destination.
    await expect(page).toHaveURL(/\/login\?(next=%2Fbooks|error=config)/);
  });
});

test.describe("responsive public pages", () => {
  const widths = [
    { name: "360 mobile", width: 360, height: 800 },
    { name: "375 mobile", width: 375, height: 812 },
    { name: "390 mobile", width: 390, height: 844 },
    { name: "430 mobile", width: 430, height: 932 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "laptop", width: 1024, height: 768 },
    { name: "desktop", width: 1440, height: 900 },
  ];

  for (const viewport of widths) {
    test(`landing and login pages fit ${viewport.name} without horizontal scroll`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const path of ["/", "/login"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${path} horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(1);
      }
    });
  }

  test("landing navigation controls stay inside a 360px viewport", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    const headerLinks = page.locator("header a, header button");
    const count = await headerLinks.count();
    for (let i = 0; i < count; i += 1) {
      const link = headerLinks.nth(i);
      if (!(await link.isVisible())) continue;
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.x).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width).toBeLessThanOrEqual(361);
      }
    }
  });
});
