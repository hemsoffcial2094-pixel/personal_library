import { expect, test } from "@playwright/test";

/**
 * Public smoke tests. They run without Supabase credentials and cover the
 * landing page, legal pages, custom 404 and the protected-route guard.
 */
test.describe("public pages", () => {
  test("landing page shows the product story and calls to action", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/LIBRARY/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your books. Your notes.");
    await expect(page.getByRole("link", { name: "Privacy Policy" }).first()).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("LIBRARY");
  });

  test("privacy policy page renders its sections", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Export and deletion" })).toBeVisible();
    await expect(page.getByText("Effective date: December 16, 2026.")).toBeVisible();
  });

  test("terms page renders its sections", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Your content" })).toBeVisible();
  });

  test("unknown routes show the custom 404 page", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This page is not on the shelf" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to my library" })).toHaveAttribute("href", "/dashboard");
  });

  test("auth pages render without console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/register");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("protected routes without a session", () => {
  for (const path of ["/dashboard", "/books", "/notes", "/settings", "/read/11111111-1111-4111-8111-111111111111"]) {
    test(`${path} redirects visitors to the login page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  }
});

test.describe("responsive layout", () => {
  test("landing page adapts to a mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(horizontalOverflow).toBeLessThanOrEqual(1);
  });
});
