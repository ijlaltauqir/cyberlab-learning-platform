import "./env";
import { chromium } from "@playwright/test";
import { eq } from "drizzle-orm";
import { closeDb, db, schema } from "@/lib/db";

/**
 * Takes the README screenshots from a running local server. It works through the first module with a
 * throwaway account, so every number in the pictures comes from real progress.
 */
const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
if (!/^http:\/\/localhost/.test(base)) throw new Error("Screenshots are taken from a local server only.");
const out = process.env.SHOTS_DIR ?? "docs/screenshots";
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const email = `screenshots.${Date.now()}@example.com`;
const post = async (path: string, data: object) => {
  const r = await context.request.post(`${base}/api${path}`, { data, headers: { origin: base } });
  if (!r.ok()) throw new Error(`${path}: ${await r.text()}`);
};
const shot = async (path: string, name: string, before?: () => Promise<void>) => {
  await page.goto(base + path, { waitUntil: "networkidle" });
  await before?.();
  await page.screenshot({ path: `${out}/${name}.png` });
};

await shot("/", "landing");
const password = `${crypto.randomUUID()}Aa`;
await post("/auth/sign-up/email", { name: "Amira Haddad", email, password });
await post("/auth/sign-in/email", { email, password });
const [module] = await db.select().from(schema.module).where(eq(schema.module.slug, "it-fundamentals"));
const quizzes = await db.select().from(schema.quiz).where(eq(schema.quiz.moduleId, module!.id));
for (const quiz of quizzes.sort((a, b) => Number(a.kind === "final") - Number(b.kind === "final"))) {
  const rows = await db.select().from(schema.question).where(eq(schema.question.quizId, quiz.id));
  await post(`/quizzes/${quiz.id}`, { answers: Object.fromEntries(rows.map((q) => [q.id, q.correct])) });
}
for (const [taskId, answer] of [["cwd", "/home/sam"], ["handover", "14 March"], ["backups", "3"]]) await post("/labs/linux-first-steps", { taskId, answer });
await post("/labs/linux-first-steps", { taskId: "folder", transcript: ["mkdir inbox"] });
for (const [taskId, answer] of [["pid", "5932"], ["parent", "invoice_viewer.exe"], ["remote", "203.0.113.77"]]) await post("/labs/windows-workstation-check", { taskId, answer });
await post("/labs/windows-workstation-check", { taskId: "stop", transcript: ["taskkill /PID 5932 /F"] });

await shot("/dashboard", "dashboard");
await shot("/modules/networking-fundamentals/addressing-and-subnets", "lesson");
await shot("/labs/packet-detective", "investigation", async () => {
  await page.getByLabel("Filter capture.pcap").fill('dns.qry.name contains "cdn-metrics"');
  await page.getByRole("button", { name: "Apply" }).click();
});
await shot("/labs/linux-first-steps", "terminal-lab", async () => {
  for (const line of ["ls -a documents", "cat documents/.archive/handover.txt"]) {
    await page.getByLabel("Command prompt").fill(line);
    await page.getByLabel("Command prompt").press("Enter");
  }
});
await db.update(schema.user).set({ role: "admin" }).where(eq(schema.user.email, email));
await shot("/labs/login-bypass", "web-lab", async () => {
  await page.getByLabel("Form body").fill("email=' OR 1=1 -- &password=x");
  await page.getByRole("button", { name: "Send request" }).click();
});
await shot("/admin/content", "admin", async () => page.locator("summary").first().click());
await page.setViewportSize({ width: 390, height: 844 });
await shot("/dashboard", "mobile");
await db.delete(schema.user).where(eq(schema.user.email, email));
await browser.close();
await closeDb();
console.log(`Saved to ${out}`);
