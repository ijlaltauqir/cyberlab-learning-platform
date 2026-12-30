import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { labs } from "@content/labs";
import { db, schema } from "@/lib/db";
import { getModuleStates } from "@/lib/services/curriculum";
import { streaks } from "@/lib/services/achievements";
import { grantModule, member, moduleBySlug, rightAnswers } from "./client";

const xpOf = async (userId: string) => (await db.select().from(schema.xpEvent).where(eq(schema.xpEvent.userId, userId))).reduce((n, e) => n + e.amount, 0);

describe("lessons and knowledge checks", () => {
  it("does not send answers with the questions", async () => {
    const { client } = await member();
    const { lessons, checkOf } = await moduleBySlug("it-fundamentals");
    const r = await client.get(`/api/quizzes/${checkOf(lessons[0]!.id).id}`);
    expect(r.status).toBe(200);
    expect(r.text).not.toContain("correct");
    expect(r.text).not.toContain("explanation");
  });
  it("completes a lesson only after its check is passed, and rewards it once", async () => {
    const { client, id } = await member();
    const { lessons, checkOf } = await moduleBySlug("it-fundamentals");
    const lesson = lessons[0]!;
    const quiz = checkOf(lesson.id);
    expect((await client.post(`/api/lessons/${lesson.id}/complete`)).json.error.code).toBe("check_required");

    const right = await rightAnswers(quiz.id);
    const wrong = Object.fromEntries(Object.entries(right).map(([k, v]) => [k, [v[0] === "a" ? "b" : "a"]]));
    const failed = await client.post(`/api/quizzes/${quiz.id}`, { answers: wrong });
    expect(failed.json.data).toMatchObject({ passed: false, scorePercent: 0, outcome: null });

    const passed = await client.post(`/api/quizzes/${quiz.id}`, { answers: right });
    expect(passed.json.data).toMatchObject({ passed: true, scorePercent: 100 });
    expect(passed.json.data.outcome.xp).toBe(20);
    expect(passed.json.data.outcome.achievements).toEqual([{ id: "first-lesson", title: "First signal" }]);
    const again = await client.post(`/api/quizzes/${quiz.id}`, { answers: right });
    expect(again.json.data.outcome.xp).toBe(0);
    expect(await xpOf(id)).toBe(20);
  });
  it("rejects incomplete, unknown and malformed answers", async () => {
    const { client } = await member();
    const { lessons, checkOf } = await moduleBySlug("it-fundamentals");
    const quiz = checkOf(lessons[1]!.id).id;
    expect((await client.post(`/api/quizzes/${quiz}`, { answers: {} })).status).toBe(400);
    expect((await client.post(`/api/quizzes/${quiz}`, { answers: { "1": "a" } })).status).toBe(400);
    expect((await client.post(`/api/quizzes/${quiz}`, { answers: {}, passed: true })).status).toBe(400);
    expect((await client.post("/api/quizzes/999999", { answers: { "1": ["a"] } })).status).toBe(404);
  });
  it("bookmarks a lesson", async () => {
    const { client, id } = await member();
    const { lessons } = await moduleBySlug("it-fundamentals");
    expect((await client.put(`/api/lessons/${lessons[0]!.id}/bookmark`)).json.data.bookmarked).toBe(true);
    await client.put(`/api/lessons/${lessons[0]!.id}/bookmark`);
    expect(await db.select().from(schema.bookmark).where(eq(schema.bookmark.userId, id))).toHaveLength(1);
    await client.delete(`/api/lessons/${lessons[0]!.id}/bookmark`);
    expect(await db.select().from(schema.bookmark).where(eq(schema.bookmark.userId, id))).toHaveLength(0);
  });
});

describe("locks", () => {
  it("cannot be bypassed through any endpoint", async () => {
    const { client } = await member();
    const { lessons, checkOf, final } = await moduleBySlug("security-engineering");
    const check = checkOf(lessons[0]!.id).id;
    const answers = await rightAnswers(check);
    for (const r of [
      await client.get(`/api/quizzes/${check}`), await client.post(`/api/quizzes/${check}`, { answers }), await client.get(`/api/quizzes/${final.id}`),
      await client.post(`/api/lessons/${lessons[0]!.id}/complete`), await client.put(`/api/lessons/${lessons[0]!.id}/bookmark`),
      await client.get("/api/labs/tune-the-rule"), await client.post("/api/labs/tune-the-rule", { taskId: "volume", answer: "34" }), await client.post("/api/labs/tune-the-rule/hint", { taskId: "volume" }),
      await client.get("/api/labs/beacon-hunt"),
    ]) expect(r.json.error.code).toBe("module_locked");
  });
  it("opens a module when all prerequisites are complete, and not before", async () => {
    const { client, id } = await member();
    await grantModule(id, "linux-for-security");
    expect((await client.get("/api/labs/harbour-assessment")).status).toBe(403);
    await grantModule(id, "web-application-security");
    expect((await client.get("/api/labs/harbour-assessment")).status).toBe(200);
  });
  it("requires the lessons before the final assessment", async () => {
    const { client } = await member();
    const { final } = await moduleBySlug("it-fundamentals");
    const r = await client.post(`/api/quizzes/${final.id}`, { answers: await rightAnswers(final.id) });
    expect(r.json.error.code).toBe("lessons_first");
  });
  it("lets instructors preview everything", async () => {
    const { client } = await member("instructor");
    expect((await client.get("/api/labs/tune-the-rule")).status).toBe(200);
  });
});

describe("labs", () => {
  it("does not send answers, hints or explanations with a lab", async () => {
    const { client } = await member();
    const r = await client.get("/api/labs/windows-workstation-check");
    expect(r.status).toBe(200);
    for (const t of labs.find((l) => l.slug === "windows-workstation-check")!.tasks) {
      expect(r.text).not.toContain(JSON.stringify(t.explanation).slice(1, -1));
      expect(r.text).not.toContain(JSON.stringify(t.hint).slice(1, -1));
    }
    expect(r.text).not.toMatch(/"accept"|"debrief":"/);
  });
  it("checks answers on the server, records progress and charges for hints", async () => {
    const { client, id } = await member();
    expect((await client.post("/api/labs/breadcrumbs", { taskId: "decode", answer: "torch" })).json.data.right).toBe(false);
    expect((await client.post("/api/labs/breadcrumbs", { taskId: "decode", answer: " Lantern " })).json.data).toMatchObject({ right: true, outcome: { xp: 15 } });
    expect((await client.post("/api/labs/breadcrumbs/hint", { taskId: "line" })).json.data.hint).toContain("grep");
    expect((await client.post("/api/labs/breadcrumbs", { taskId: "line", answer: "/opt/boxes" })).json.data.outcome.xp).toBe(10);
    const done = (await client.post("/api/labs/breadcrumbs", { taskId: "final", answer: "ferryman" })).json.data;
    expect(done.state.completed).toBe(true);
    expect(done.debrief).toBeTruthy();
    expect(done.outcome.achievements.map((a: { id: string }) => a.id)).toEqual(["first-lab"]);
    expect((await client.post("/api/labs/breadcrumbs", { taskId: "final", answer: "ferryman" })).json.data.outcome.xp).toBe(0);
    expect(await xpOf(id)).toBe(40);
  });
  it("replays terminal commands instead of trusting a result from the browser", async () => {
    const { client } = await member();
    const path = "/api/labs/linux-first-steps";
    expect((await client.post(path, { taskId: "folder", transcript: ["ls"] })).json.data.right).toBe(false);
    expect((await client.post(path, { taskId: "folder", solved: true })).status).toBe(400);
    expect((await client.post(path, { taskId: "folder", transcript: ["cd documents", "mkdir ~/inbox"] })).json.data.right).toBe(true);
  });
  it("keeps parallel submissions from losing or doubling progress", async () => {
    const { client, id } = await member();
    const send = (taskId: string, answer: string) => client.post("/api/labs/breadcrumbs", { taskId, answer });
    await Promise.all([send("decode", "lantern"), send("line", "/opt/boxes"), send("final", "ferryman"), send("decode", "lantern"), send("final", "ferryman")]);
    const [row] = await db.select().from(schema.labProgress).where(eq(schema.labProgress.userId, id));
    expect([...row!.solvedTasks].sort()).toEqual(["decode", "final", "line"]);
    expect(row!.completedAt).not.toBeNull();
    expect(await xpOf(id)).toBe(45);
  });
});

describe("a whole module", () => {
  let user: Awaited<ReturnType<typeof member>>;
  beforeAll(async () => { user = await member(); });

  it("goes from first lesson to certificate and opens the next modules", async () => {
    const { client, id } = user;
    const viewer = { id, role: "student" as const };
    const { module, lessons, final, checkOf } = await moduleBySlug("it-fundamentals");
    for (const l of lessons) expect((await client.post(`/api/quizzes/${checkOf(l.id).id}`, { answers: await rightAnswers(checkOf(l.id).id) })).json.data.passed).toBe(true);

    const all = await rightAnswers(final.id);
    const keys = Object.keys(all);
    const weak = Object.fromEntries(keys.map((k, i) => [k, i < 4 ? all[k]! : [all[k]![0] === "a" ? "b" : "a"]]));
    const failed = (await client.post(`/api/quizzes/${final.id}`, { answers: weak })).json.data;
    expect(failed).toMatchObject({ passed: false, scorePercent: 50 });
    expect(JSON.stringify(failed)).not.toContain("explanation");
    expect(JSON.stringify(failed)).not.toContain('"correct"');
    const passed = (await client.post(`/api/quizzes/${final.id}`, { answers: all })).json.data;
    expect(passed.outcome).toMatchObject({ xp: 100, moduleCompleted: null });
    expect(passed.outcome.achievements.map((a: { id: string }) => a.id)).toContain("perfect-final");

    const lab = (slug: string, body: object) => client.post(`/api/labs/${slug}`, body);
    await lab("linux-first-steps", { taskId: "cwd", answer: "/home/sam" });
    await lab("linux-first-steps", { taskId: "handover", answer: "14 March" });
    await lab("linux-first-steps", { taskId: "backups", answer: "3" });
    await lab("linux-first-steps", { taskId: "folder", transcript: ["mkdir inbox"] });
    await lab("windows-workstation-check", { taskId: "pid", answer: "5932" });
    await lab("windows-workstation-check", { taskId: "parent", answer: "invoice_viewer.exe" });
    await lab("windows-workstation-check", { taskId: "remote", answer: "203.0.113.77" });
    expect((await getModuleStates(viewer)).find((m) => m.slug === "networking-fundamentals")!.unlocked).toBe(false);
    const last = (await lab("windows-workstation-check", { taskId: "stop", transcript: ["taskkill /PID 5932 /F"] })).json.data;
    expect(last.outcome.moduleCompleted).toBe(module.title);

    const states = await getModuleStates(viewer);
    expect(states.find((m) => m.slug === "it-fundamentals")).toMatchObject({ completed: true, percent: 100 });
    expect(states.filter((m) => m.unlocked).map((m) => m.slug).sort()).toEqual(["it-fundamentals", "linux-for-security", "networking-fundamentals"]);
    const certificates = await db.select().from(schema.moduleCompletion).where(and(eq(schema.moduleCompletion.userId, id), eq(schema.moduleCompletion.moduleId, module.id)));
    expect(certificates).toHaveLength(1);
  });

  it("limits attempts at a final assessment", async () => {
    const { final } = await moduleBySlug("it-fundamentals");
    const answers = await rightAnswers(final.id);
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await user.client.post(`/api/quizzes/${final.id}`, { answers })).status);
    expect(codes.at(-1)).toBe(429);
  });
});

it("counts streaks in whole UTC days", () => {
  expect(streaks([], "2026-03-10")).toEqual({ current: 0, longest: 0 });
  expect(streaks(["2026-03-08", "2026-03-09", "2026-03-10"], "2026-03-10")).toEqual({ current: 3, longest: 3 });
  expect(streaks(["2026-03-08", "2026-03-09"], "2026-03-10")).toEqual({ current: 2, longest: 2 });
  expect(streaks(["2026-03-07", "2026-03-08"], "2026-03-10")).toEqual({ current: 0, longest: 2 });
  expect(streaks(["2026-02-28", "2026-03-01"], "2026-03-01")).toEqual({ current: 2, longest: 2 });
});

it("searches titles and text without treating input as a pattern", async () => {
  const { client } = await member();
  const find = async (q: string) => (await client.get(`/api/search?q=${encodeURIComponent(q)}`)).json.data as { title: string; locked: boolean }[];
  expect((await find("subnet")).some((h) => h.title === "IP addresses and subnetting" && h.locked)).toBe(true);
  expect(await find("%%")).toEqual([]);
  expect(await find("' OR 1=1 --")).toBeDefined();
  expect(await find("x")).toEqual([]);
});
