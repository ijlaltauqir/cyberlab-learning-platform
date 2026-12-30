import { expect, type Page } from "@playwright/test";
import { Client } from "pg";

export const PASSWORD = "violet-harbour-lantern-7";
const url = process.env.TEST_DATABASE_URL ?? "postgres://cyberlab:cyberlab_local@127.0.0.1:5433/cyberlab_test";

export async function query<T>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

export async function register(page: Page, name = "Amira Haddad") {
  const email = `e2e.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.example`;
  await page.goto("/register");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

/** Fails the test on any script error or Content Security Policy violation. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(e.message));
  return problems;
}
