import { expect, test } from "@playwright/test";
import { query, register, watch } from "./helpers";

const open = ["/", "/login", "/register", "/privacy"];
const member = ["/dashboard", "/paths", "/courses", "/modules/it-fundamentals", "/modules/networking-fundamentals/addressing-and-subnets", "/modules/it-fundamentals/final", "/labs/linux-first-steps", "/labs/suspicious-login", "/labs/login-bypass", "/terminal", "/challenges", "/achievements", "/progress", "/bookmarks", "/profile", "/settings", "/search?q=dns", "/admin", "/admin/content", "/admin/content/quizzes/1", "/admin/users", "/admin/issues", "/admin/audit"];

test("no page scrolls sideways or logs an error", async ({ page }) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  const check = async (path: string) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `${path} is ${extra}px too wide`).toBeLessThanOrEqual(0);
    await expect(page.locator("h1").first(), path).toBeVisible();
  };
  for (const path of open) await check(path);
  const email = await register(page);
  await query(`update "user" set role = 'admin' where email = $1`, [email]);
  for (const path of member) await check(path);
  expect(problems).toEqual([]);
});

test("narrow phones and mid-sized windows fit their content", async ({ page, isMobile }) => {
  test.skip(isMobile, "Sets its own window sizes.");
  test.setTimeout(150_000);
  await register(page);
  for (const width of [320, 375, 1024, 1150, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/dashboard", "/terminal", "/courses", "/labs/linux-first-steps", "/progress", "/settings"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(extra, `${path} is ${extra}px too wide at ${width}px`).toBeLessThanOrEqual(0);
      // Titles and lock icons must stay inside their card on the curriculum map.
      const spilled = await page.locator("main a[href^='/modules/']").evaluateAll((cards) => cards.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent));
      expect(spilled, `cards at ${width}px`).toEqual([]);
    }
  }
});

test("security headers are present on pages", async ({ request }) => {
  const a = await request.get("/");
  const b = await request.get("/");
  const csp = a.headers()["content-security-policy"]!;
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic';/);
  expect(csp).not.toMatch(/script-src[^;]*unsafe/);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toBe(b.headers()["content-security-policy"]);
  const h = a.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["strict-transport-security"]).toContain("max-age=63072000");
  expect(h["x-powered-by"]).toBeUndefined();
  expect(h["access-control-allow-origin"]).toBeUndefined();
  expect((await request.get("/api/search?q=dns")).headers()["cache-control"]).toBe("no-store");
});

test("the menu works on small screens", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The menu button exists only on small screens.");
  await register(page);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Courses" }).click();
  await expect(page).toHaveURL(/\/courses/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
