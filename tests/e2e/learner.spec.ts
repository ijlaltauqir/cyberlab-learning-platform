import { expect, test } from "@playwright/test";
import { PASSWORD, query, register, watch } from "./helpers";

test("register, learn, pass a check, sign out and back in", async ({ page }) => {
  const problems = watch(page);
  const email = await register(page);
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How a computer runs a program");

  const questions = await query<{ prompt: string; text: string }>(`select q.prompt, o->>'text' as text from question q join quiz z on z.id = q.quiz_id join lesson l on l.id = z.lesson_id, jsonb_array_elements(q.options) o where l.slug = 'how-computers-work' and q.correct ? (o->>'id')`);
  await expect(page.getByRole("button", { name: "Submit answers" })).toBeDisabled();
  for (const q of questions) await page.getByRole("group", { name: q.prompt }).getByLabel(q.text).check();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByText("Passed: 100%")).toBeVisible();
  await expect(page.getByText("Achievement earned: First signal")).toBeVisible();

  await page.getByRole("button", { name: "Bookmark" }).click();
  await expect(page.getByRole("button", { name: "Bookmarked" })).toBeVisible();
  await page.goto("/bookmarks");
  await expect(page.getByRole("link", { name: "How a computer runs a program" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByText("Programs, processes and services")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("not-the-right-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect(problems.filter((p) => !p.includes("401"))).toEqual([]);
});

test("solve a terminal lab with the keyboard", async ({ page }) => {
  const problems = watch(page);
  await register(page);
  await page.goto("/labs/linux-first-steps");
  const prompt = page.getByLabel("Command prompt");
  const type = async (line: string) => { await prompt.fill(line); await prompt.press("Enter"); };
  await type("pwd");
  await expect(page.getByRole("log")).toContainText("/home/sam");
  await prompt.fill("cat doc");
  await prompt.press("Tab");
  await expect(prompt).toHaveValue("cat documents/");
  await type("cat documents/.archive/handover.txt");
  await expect(page.getByRole("log")).toContainText("14 March");
  await prompt.press("ArrowUp");
  await expect(prompt).toHaveValue("cat documents/.archive/handover.txt");

  const task = (n: number) => page.locator("main ol > li").nth(n);
  await task(0).getByRole("textbox").fill("/home/sam");
  await task(0).getByRole("button", { name: "Check answer" }).click();
  await expect(task(0)).toContainText("prints the current directory");
  await task(3).getByRole("button", { name: "Check my work" }).click();
  await expect(task(3)).toContainText("not in the required state yet");
  await type("mkdir ~/inbox");
  await task(3).getByRole("button", { name: "Check my work" }).click();
  await expect(task(3)).toContainText("works from any directory");
  await page.reload();
  await expect(page.getByText("2 of 4 solved")).toBeVisible();
  expect(problems).toEqual([]);
});

test("exploit and fix a toy web application as an instructor", async ({ page }) => {
  const problems = watch(page);
  const email = await register(page, "Lab Instructor");
  await query(`update "user" set role = 'instructor' where email = $1`, [email]);
  await page.goto("/labs/comment-wall");
  await page.getByLabel("Form body").fill("text=<img src=x onerror=\"window.pwned=1\">");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByLabel("Method").selectOption("GET");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("this page would run code")).toBeVisible();
  // The markup is displayed, never executed.
  expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
  await page.getByRole("button", { name: "Check my work" }).first().click();
  await expect(page.getByText("Your text became an element in the page.")).toBeVisible();
  expect(problems).toEqual([]);
});

test("investigate events with the filter", async ({ page }) => {
  const email = await register(page);
  await query(`update "user" set role = 'instructor' where email = $1`, [email]);
  await page.goto("/labs/suspicious-login");
  const filter = page.getByLabel("Filter Security events");
  await filter.fill("event_id=4720");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("User account created: helpdesk2")).toBeVisible();
  await filter.fill("colour=red");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText('Unknown field "colour"')).toBeVisible();
});

test("locked content explains what to do", async ({ page }) => {
  await register(page);
  for (const path of ["/modules/penetration-testing", "/modules/penetration-testing/scope-and-method", "/modules/penetration-testing/final", "/labs/harbour-assessment"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("is locked");
  }
  await page.goto("/labs/persistence-hunt");
  await expect(page.getByRole("link", { name: "Linux for cybersecurity" })).toBeVisible();
});

test("change settings, download data and delete the account", async ({ page }) => {
  await register(page);
  await page.goto("/settings");
  await page.getByLabel("Name").fill("Amira H.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  expect((await download).suggestedFilename()).toBe("cyberlab-data.json");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByLabel("Enter your password to confirm").fill(PASSWORD);
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("Your account and learning history were deleted.")).toBeVisible();
});
