import { desc, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/lib/db";
import { consume } from "@/lib/security/rate-limit";
import { getOverview } from "@/lib/services/admin";
import { safeMessage } from "@/lib/security/safe-error";
import { Client, grantModule, member, moduleBySlug, routes, type Client as C } from "./client";

const PUBLIC = ["/api/auth/[...all]", "/api/health"];
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const sample = (pattern: string) => pattern.replace("[id]", "1").replace("[slug]", "breadcrumbs");
const course = { slug: "test-course", title: "Test course", category: "Testing", summary: "Created by the integration tests.", position: 50, published: false };

describe("every application endpoint", () => {
  const endpoints = routes.filter((r) => !PUBLIC.includes(r.pattern)).flatMap((r) => METHODS.filter((m) => r.module[m]).map((m) => [m, r.pattern] as const));
  it("is covered by this list", () => expect(endpoints.length).toBeGreaterThan(20));

  it.each(endpoints)("%s %s needs a session", async (method, pattern) => {
    expect((await new Client().request(method, sample(pattern), method === "GET" ? undefined : {})).status).toBe(401);
  });
  it.each(endpoints.filter(([m]) => m !== "GET"))("%s %s refuses other origins", async (method, pattern) => {
    const { client } = await member("admin");
    for (const origin of ["https://evil.example", "null", null, "http://localhost:3000.evil.example"]) expect((await client.request(method, sample(pattern), {}, { origin })).status).toBe(403);
  });
  it.each(endpoints.filter(([, p]) => p.startsWith("/api/admin")))("%s %s refuses students", async (method, pattern) => {
    const { client } = await member("student");
    expect((await client.request(method, sample(pattern), method === "GET" ? undefined : {})).status).toBe(403);
  });
});

describe("roles", () => {
  it("lets instructors edit but not delete, manage users or read the audit log", async () => {
    const { client } = await member("instructor");
    const made = await client.post("/api/admin/courses", { ...course, slug: "by-instructor" });
    expect(made.status).toBe(200);
    const id = made.json.data.id;
    expect((await client.put(`/api/admin/courses/${id}`, { ...course, slug: "by-instructor", title: "Changed title" })).status).toBe(200);
    expect((await client.delete(`/api/admin/courses/${id}`)).status).toBe(403);
    expect((await client.get("/api/admin/users")).status).toBe(403);
    expect((await client.put(`/api/admin/users/${"x".repeat(20)}/role`, { role: "admin" })).status).toBe(403);
  });
  it("applies a role change on the next request and records it", async () => {
    const admin = await member("admin");
    const target = await member("student");
    expect((await admin.client.put(`/api/admin/users/${target.id}/role`, { role: "instructor" })).status).toBe(200);
    expect((await target.client.post("/api/admin/courses", { ...course, slug: `promoted-${Date.now()}` })).status).toBe(200);
    await admin.client.put(`/api/admin/users/${target.id}/role`, { role: "student" });
    expect((await target.client.post("/api/admin/courses", { ...course, slug: `demoted-${Date.now()}` })).status).toBe(403);
    const log = await db.select().from(schema.auditLog).where(eq(schema.auditLog.target, `user:${target.id}`)).orderBy(desc(schema.auditLog.id));
    expect(log.map((l) => l.detail)).toEqual([{ from: "instructor", to: "student" }, { from: "student", to: "instructor" }]);
  });
  it("never removes the last administrator", async () => {
    await db.update(schema.user).set({ role: "student" }).where(eq(schema.user.role, "admin"));
    const [a, b] = [await member("admin"), await member("admin")];
    const results = await Promise.all([a.client.put(`/api/admin/users/${a.id}/role`, { role: "student" }), b.client.put(`/api/admin/users/${b.id}/role`, { role: "student" })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it("cannot raise a role through the profile endpoint", async () => {
    const { client, id } = await member();
    for (const body of [{ role: "admin" }, { name: "Eve", role: "admin" }, { __proto__: { role: "admin" }, name: "Eve", email: "x@y.example" }]) await client.patch("/api/profile", body);
    const [user] = await db.select().from(schema.user).where(eq(schema.user.id, id));
    expect(user!.role).toBe("student");
  });
});

describe("content administration", () => {
  it("creates, edits and deletes a course with modules, lessons and quizzes, and logs it", async () => {
    const { client, id: actor } = await member("admin");
    const post = async (path: string, body: object) => { const r = await client.post(`/api/admin/${path}`, body); expect(r.status, r.text).toBe(200); return r.json.data.id as number; };
    const courseId = await post("courses", { ...course, slug: "crud-course", published: true });
    const base = { courseId, title: "Crud module", summary: "A module for testing.", overview: "", level: "beginner", minutes: 10, objectives: ["One"], position: 1, published: true, requires: [] };
    const first = await post("modules", { ...base, slug: "crud-one" });
    const second = await post("modules", { ...base, slug: "crud-two", requires: [first] });
    const lessonId = await post("lessons", { moduleId: first, slug: "crud-lesson", title: "Crud lesson", objectives: [], body: "A lesson body that is long enough.", minutes: 5, position: 0, published: true });
    const question = { prompt: "Is this a test?", options: [{ id: "a", text: "Yes" }, { id: "b", text: "No" }], correct: ["a"], explanation: "It is a test." };
    const quiz = { moduleId: first, lessonId, kind: "check", title: "Crud check", passPercent: 100, questions: [question] };
    const quizId = await post("quizzes", quiz);

    const cycle = await client.put(`/api/admin/modules/${first}`, { ...base, slug: "crud-one", requires: [second] });
    expect(cycle.json.error.code).toBe("cycle");
    expect((await client.post("/api/admin/courses", { ...course, slug: "crud-course" })).json.error.code).toBe("duplicate");
    expect((await client.post("/api/admin/quizzes", quiz)).json.error.code).toBe("duplicate");
    expect((await client.put(`/api/admin/quizzes/${quizId}`, { ...quiz, questions: [{ ...question, correct: ["d"] }] })).status).toBe(400);
    expect((await client.put(`/api/admin/quizzes/${quizId}`, { ...quiz, questions: [] })).status).toBe(400);

    expect((await client.delete(`/api/admin/courses/${courseId}`)).status).toBe(200);
    expect((await client.delete(`/api/admin/courses/${courseId}`)).status).toBe(404);
    expect(await db.select().from(schema.lesson).where(eq(schema.lesson.id, lessonId))).toHaveLength(0);
    const actions = (await db.select().from(schema.auditLog).where(eq(schema.auditLog.actorId, actor))).map((l) => l.action);
    expect(actions).toEqual(["course.create", "module.create", "module.create", "lesson.create", "quiz.create", "course.delete"]);
  });
  it("hides drafts from students", async () => {
    const { module } = await moduleBySlug("it-fundamentals");
    const { client } = await member();
    const { lessons } = await moduleBySlug("it-fundamentals");
    await db.update(schema.module).set({ published: false }).where(eq(schema.module.id, module.id));
    try {
      expect((await client.put(`/api/lessons/${lessons[0]!.id}/bookmark`)).status).toBe(404);
    } finally {
      await db.update(schema.module).set({ published: true }).where(eq(schema.module.id, module.id));
    }
  });
  it("hides the reporter's name from instructors", async () => {
    const { client } = await member();
    await client.post("/api/issues", { location: "/modules/it-fundamentals", message: "There is a typing error here" });
    const { listIssues } = await import("@/lib/services/admin");
    expect((await listIssues({ id: "x", role: "instructor" })).every((i) => i.reporter === null)).toBe(true);
    expect((await listIssues({ id: "x", role: "admin" })).some((i) => i.reporter !== null)).toBe(true);
  });
});

describe("administrator views", () => {
  it("show correct figures for users and modules", async () => {
    const admin = await member("admin");
    const learner = await member();
    await learner.client.post("/api/labs/breadcrumbs", { taskId: "decode", answer: "lantern" });
    const { module, lessons } = await moduleBySlug("it-fundamentals");
    const before = (await getOverview()).perModule.find((m) => m.id === module.id)!;
    await db.insert(schema.lessonProgress).values([{ userId: learner.id, lessonId: lessons[0]!.id }, { userId: learner.id, lessonId: lessons[1]!.id }]);
    await grantModule(learner.id, "it-fundamentals");
    const after = (await getOverview()).perModule.find((m) => m.id === module.id)!;
    expect([after.started - before.started, after.completed - before.completed]).toEqual([1, 1]);
    const r = await admin.client.get(`/api/admin/users?q=${encodeURIComponent(learner.email)}`);
    expect(r.json.data).toMatchObject({ total: 1, rows: [{ id: learner.id, xp: 15, modules: 1, role: "student" }] });
    expect(r.text).not.toMatch(/argon2|token/);
  });
  it("keep statements and parameters out of the log", () => {
    const error = new Error("Failed query: select * from user where email = $1\nparams: secret@test.example", { cause: { code: "42702", message: 'column "secret@test.example" is ambiguous' } });
    expect(safeMessage(error)).toBe('database error 42702: column "..." is ambiguous');
  });
});

describe("one learner's records", () => {
  it("are never returned to another learner", async () => {
    const [a, b] = [await member(), await member()];
    await a.client.post("/api/labs/breadcrumbs", { taskId: "decode", answer: "lantern" });
    expect((await b.client.get("/api/labs/breadcrumbs")).json.data.state.solved).toEqual([]);
    for (const query of [`?userId=${a.id}`, `?id=${a.id}`]) {
      const r = await b.client.get(`/api/profile/export${query}`);
      expect(r.json.data.profile.email).toBe(b.email);
      expect(r.text).not.toContain(a.email);
    }
  });
  it("export contains no secrets", async () => {
    const { client } = await member();
    const { text } = await client.get("/api/profile/export");
    expect(text).not.toMatch(/argon2|token|password/i);
  });
});

describe("hostile input", () => {
  const send = async (work: (c: C) => Promise<{ status: number; text: string }>) => work((await member("admin")).client);
  it.each(["1 OR 1=1", "1;drop table course", "1'--", "-1", "0", "99999999999999", "1e3", "../1"])("refuses the id %s", async (id) => {
    const r = await send((c) => c.delete(`/api/admin/courses/${encodeURIComponent(id)}`));
    // 1e3 is a valid number for a course that does not exist.
    expect([400, 404]).toContain(r.status);
    expect(await db.execute(sql`select count(*)::int as n from course`).then((x) => (x.rows[0] as { n: number }).n)).toBeGreaterThanOrEqual(6);
  });
  it.each(["../../etc/passwd", "constructor", "__proto__", "breadcrumbs'--"])("treats the lab slug %s as unknown", async (slug) => {
    const r = await send((c) => c.get(`/api/labs/${encodeURIComponent(slug)}`));
    expect([400, 404]).toContain(r.status);
  });
  it("stores SQL and markup as plain text", async () => {
    const { client } = await member();
    const message = "Robert'); drop table lesson;-- <script>alert(1)</script>";
    expect((await client.post("/api/issues", { location: "/dashboard", message })).status).toBe(200);
    const [row] = await db.select().from(schema.issueReport).orderBy(desc(schema.issueReport.id)).limit(1);
    expect(row!.message).toBe(message);
  });
  it.each(["https://evil.example", "//evil.example", "javascript:alert(1)", "/a?b=1", "/<x>"])("refuses the report location %s", async (location) => {
    expect((await send((c) => c.post("/api/issues", { location, message: "A message that is long enough" }))).status).toBe(400);
  });
  it("refuses file uploads, other content types, broken JSON and huge bodies", async () => {
    const { client } = await member();
    const form = new FormData();
    form.set("file", new Blob(["<?php ?>"]), "shell.php");
    expect((await client.request("POST", "/api/issues", undefined, { raw: form, headers: { "content-type": "multipart/form-data; boundary=x" } })).status).toBe(415);
    expect((await client.request("POST", "/api/issues", undefined, { raw: "a=1", headers: { "content-type": "text/plain" } })).status).toBe(415);
    expect((await client.request("POST", "/api/issues", undefined, { raw: "{" })).status).toBe(400);
    expect((await client.request("POST", "/api/issues", undefined, { raw: JSON.stringify({ message: "x".repeat(300_000) }) })).status).toBe(413);
  });
  it("does not reveal internals when something breaks", async () => {
    const { client } = await member("admin");
    const { module } = await moduleBySlug("it-fundamentals");
    const r = await client.post("/api/admin/lessons", { moduleId: module.id, slug: "nul", title: "NUL byte", objectives: [], body: `Body with a NUL \u0000 byte that PostgreSQL refuses.`, minutes: 5, position: 0, published: false });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.text).not.toMatch(/insert into|select |postgres|at .*\.ts|invalid byte/i);
  });
  it("grades a hostile regular expression quickly", async () => {
    const { client } = await member("instructor");
    const start = Date.now();
    const transcript = Array.from({ length: 200 }, () => "grep -E '(a+)+$|(.*)*x' /var/log/auth.log | sort | uniq -c");
    const r = await client.post("/api/labs/persistence-hunt", { taskId: "cron", transcript });
    expect(r.json.data.right).toBe(false);
    expect(Date.now() - start).toBeLessThan(4000);
  });
});

describe("rate limiter", () => {
  it("counts parallel requests exactly", async () => {
    const results = await Promise.all(Array.from({ length: 30 }, () => consume("test:parallel", { window: 60, max: 10 })));
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
    expect(results.find((r) => !r.allowed)!.retryAfter).toBeGreaterThan(0);
  });
  it("starts again after the window", async () => {
    const rule = { window: 10, max: 1 };
    const now = Date.now();
    expect((await consume("test:window", rule, now)).allowed).toBe(true);
    expect((await consume("test:window", rule, now + 5000)).allowed).toBe(false);
    expect((await consume("test:window", rule, now + 10_000)).allowed).toBe(true);
  });
  it("limits the API per user", async () => {
    const { client } = await member();
    let r;
    for (let i = 0; i < 11; i++) r = await client.post("/api/issues", { location: "/dashboard", message: `Report number ${i} for the limit` });
    expect(r!.status).toBe(429);
    expect(Number(r!.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
