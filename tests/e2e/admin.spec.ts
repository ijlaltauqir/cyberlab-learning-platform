import { expect, test } from "@playwright/test";
import { query, register, watch } from "./helpers";

test("students see no trace of the admin area", async ({ page }) => {
  await register(page);
  await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(0);
  for (const path of ["/admin", "/admin/content", "/admin/users", "/admin/audit", "/admin/content/courses/new"]) {
    await page.goto(path);
    await expect(page.getByText("This page does not exist")).toBeVisible();
  }
});

test("an administrator publishes a course and it reaches learners", async ({ page, browser }) => {
  const problems = watch(page);
  const email = await register(page, "Platform Admin");
  await query(`update "user" set role = 'admin' where email = $1`, [email]);
  const stamp = Date.now();
  await page.goto("/admin/content/courses/new");
  await page.getByLabel("Title").fill(`Course ${stamp}`);
  await page.getByLabel("Category").fill("Testing");
  await page.getByLabel("Summary").fill("A course created by the browser test.");
  await page.getByLabel("Published").check();
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page).toHaveURL(/courses\/\d+$/);
  const course = page.url().split("/").pop();

  await page.goto(`/admin/content/modules/new?course=${course}`);
  await page.getByLabel("Title").fill(`Module ${stamp}`);
  await page.getByLabel("Summary").fill("A module created by the browser test.");
  await page.getByLabel("Published").check();
  await page.getByRole("button", { name: "Create module" }).click();
  await expect(page).toHaveURL(/modules\/\d+$/);
  const moduleId = page.url().split("/").pop();

  await page.goto(`/admin/content/lessons/new?module=${moduleId}`);
  await page.getByLabel("Title").fill(`Lesson ${stamp}`);
  await page.getByLabel("Lesson text").fill("## Heading\n\nText with **bold** and <script>window.pwned = 1</script> and [a link](javascript:alert(1)).");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("heading", { name: "Heading" })).toBeVisible();
  await page.getByLabel("Published").check();
  await page.getByRole("button", { name: "Create lesson" }).click();
  await expect(page).toHaveURL(/lessons\/\d+$/);

  const student = await (await browser.newContext()).newPage();
  await register(student);
  await student.goto(`/modules/module-${stamp}/lesson-${stamp}`);
  await expect(student.getByRole("heading", { level: 1 })).toHaveText(`Lesson ${stamp}`);
  expect(await student.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
  expect(await student.getByText("a link").getAttribute("href")).toBe("");
  await student.getByRole("button", { name: "Mark lesson as complete" }).click();
  await expect(student.getByText("Lesson complete.")).toBeVisible();

  await page.goto("/admin/audit");
  await expect(page.getByText(`title: Lesson ${stamp}`)).toBeVisible();
  await page.goto(`/admin/content/courses/${course}`);
  await page.getByRole("button", { name: "Delete course" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete course" }).click();
  await expect(page).toHaveURL(/\/admin\/content$/);
  await expect(page.getByText(`Course ${stamp}`)).toHaveCount(0);
  expect(problems).toEqual([]);
});
