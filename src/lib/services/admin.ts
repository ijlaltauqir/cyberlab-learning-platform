import { and, asc, count, desc, eq, gte, ilike, ne, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { ApiError, notFoundError } from "@/lib/api/errors";
import { can, type Role } from "@/lib/auth/permissions";
import { db, schema, type Tx } from "@/lib/db";
import type { courseSchema, lessonSchema, moduleSchema, quizSchema } from "@/lib/validation";
import type { Viewer } from "./curriculum";

const PAGE = 25;
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

async function audit(tx: Tx, actor: Viewer, action: string, target: string, detail: Record<string, unknown> = {}) {
  await tx.insert(schema.auditLog).values({ actorId: actor.id, actorRole: actor.role, action, target, detail });
}

/** Turns database constraint errors into messages an editor can act on. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
    if (code === "23505") throw new ApiError(409, "duplicate", "Something with this address (slug), or a quiz for this lesson, already exists.");
    if (code === "23503") throw new ApiError(409, "missing_parent", "The item this belongs to no longer exists.");
    throw error;
  }
}

/** Publishing is visible to every learner, so an edit must not quietly unpublish or publish without a trace. */
const changed = (before: Record<string, unknown>, after: Record<string, unknown>) => Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));

/* ---------- Courses ---------- */
export const listCourses = () =>
  db.select({ id: schema.course.id, slug: schema.course.slug, title: schema.course.title, category: schema.course.category, summary: schema.course.summary, position: schema.course.position, published: schema.course.published, modules: count(schema.module.id) })
    .from(schema.course).leftJoin(schema.module, eq(schema.module.courseId, schema.course.id)).groupBy(schema.course.id).orderBy(asc(schema.course.position), asc(schema.course.id));

export const saveCourse = (actor: Viewer, id: number | null, input: z.output<typeof courseSchema>) =>
  guarded(() => db.transaction(async (tx) => {
    if (id === null) {
      const [row] = await tx.insert(schema.course).values(input).returning();
      await audit(tx, actor, "course.create", `course:${row!.id}`, { title: row!.title });
      return { id: row!.id };
    }
    const [before] = await tx.select().from(schema.course).where(eq(schema.course.id, id)).for("update");
    if (!before) throw notFoundError("That course");
    await tx.update(schema.course).set(input).where(eq(schema.course.id, id));
    await audit(tx, actor, "course.update", `course:${id}`, { title: input.title, changed: changed(before, input) });
    return { id };
  }));

/* ---------- Modules ---------- */
async function assertNoCycle(tx: Tx, moduleId: number, requires: number[]) {
  const links = await tx.select().from(schema.modulePrerequisite).where(ne(schema.modulePrerequisite.moduleId, moduleId));
  const stack = [...requires];
  const seen = new Set<number>();
  while (stack.length) {
    const next = stack.pop()!;
    if (next === moduleId) throw new ApiError(400, "cycle", "These prerequisites form a circle, so nobody could ever open the module.");
    if (seen.has(next)) continue;
    seen.add(next);
    stack.push(...links.filter((l) => l.moduleId === next).map((l) => l.requiresId));
  }
}

export const saveModule = (actor: Viewer, id: number | null, input: z.output<typeof moduleSchema>) =>
  guarded(() => db.transaction(async (tx) => {
    const { requires, ...values } = input;
    let moduleId = id;
    if (moduleId === null) {
      const [row] = await tx.insert(schema.module).values(values).returning();
      moduleId = row!.id;
      await audit(tx, actor, "module.create", `module:${moduleId}`, { title: values.title });
    } else {
      const [before] = await tx.select().from(schema.module).where(eq(schema.module.id, moduleId)).for("update");
      if (!before) throw notFoundError("That module");
      await tx.update(schema.module).set(values).where(eq(schema.module.id, moduleId));
      await audit(tx, actor, "module.update", `module:${moduleId}`, { title: values.title, changed: changed(before, values) });
    }
    const unique = [...new Set(requires)];
    await assertNoCycle(tx, moduleId, unique);
    await tx.delete(schema.modulePrerequisite).where(eq(schema.modulePrerequisite.moduleId, moduleId));
    if (unique.length) await tx.insert(schema.modulePrerequisite).values(unique.map((requiresId) => ({ moduleId: moduleId!, requiresId })));
    return { id: moduleId };
  }));

/* ---------- Lessons ---------- */
export const saveLesson = (actor: Viewer, id: number | null, input: z.output<typeof lessonSchema>) =>
  guarded(() => db.transaction(async (tx) => {
    if (id === null) {
      const [row] = await tx.insert(schema.lesson).values(input).returning();
      await audit(tx, actor, "lesson.create", `lesson:${row!.id}`, { title: row!.title });
      return { id: row!.id };
    }
    const [before] = await tx.select().from(schema.lesson).where(eq(schema.lesson.id, id)).for("update");
    if (!before) throw notFoundError("That lesson");
    await tx.update(schema.lesson).set(input).where(eq(schema.lesson.id, id));
    if (before.moduleId !== input.moduleId) await tx.update(schema.quiz).set({ moduleId: input.moduleId }).where(eq(schema.quiz.lessonId, id));
    await audit(tx, actor, "lesson.update", `lesson:${id}`, { title: input.title, changed: changed(before, input) });
    return { id };
  }));

/* ---------- Quizzes ---------- */
export const saveQuiz = (actor: Viewer, id: number | null, input: z.output<typeof quizSchema>) =>
  guarded(() => db.transaction(async (tx) => {
    const { questions, ...values } = input;
    if (values.lessonId !== null) {
      const [lesson] = await tx.select({ moduleId: schema.lesson.moduleId }).from(schema.lesson).where(eq(schema.lesson.id, values.lessonId));
      if (lesson?.moduleId !== values.moduleId) throw new ApiError(400, "wrong_module", "That lesson belongs to a different module.");
    } else {
      const others = await tx.select({ id: schema.quiz.id }).from(schema.quiz).where(and(eq(schema.quiz.moduleId, values.moduleId), eq(schema.quiz.kind, "final")));
      if (others.some((o) => o.id !== id)) throw new ApiError(409, "duplicate", "This module already has a final assessment.");
    }
    let quizId = id;
    if (quizId === null) {
      quizId = (await tx.insert(schema.quiz).values(values).returning())[0]!.id;
    } else {
      const updated = await tx.update(schema.quiz).set(values).where(eq(schema.quiz.id, quizId)).returning();
      if (!updated.length) throw notFoundError("That quiz");
      await tx.delete(schema.question).where(eq(schema.question.quizId, quizId));
    }
    await tx.insert(schema.question).values(questions.map((q, position) => ({ quizId: quizId!, position, ...q })));
    await audit(tx, actor, id === null ? "quiz.create" : "quiz.update", `quiz:${quizId}`, { title: values.title, questions: questions.length });
    return { id: quizId };
  }));

/* ---------- Deletion ---------- */
const TABLES = { course: schema.course, module: schema.module, lesson: schema.lesson, quiz: schema.quiz } as const;
export type Deletable = keyof typeof TABLES;

export const remove = (actor: Viewer, kind: Deletable, id: number) =>
  db.transaction(async (tx) => {
    const table = TABLES[kind];
    const rows = await tx.delete(table).where(eq(table.id, id)).returning({ title: table.title });
    if (!rows[0]) throw notFoundError(`That ${kind}`);
    await audit(tx, actor, `${kind}.delete`, `${kind}:${id}`, { title: rows[0].title });
    return { id };
  });

/* ---------- People ---------- */
// In a single-table select the query builder writes columns without their table, which is ambiguous
// inside a subquery. The outer column is therefore spelled out in the subqueries below.
export async function listUsers(search: string, page: number) {
  const s = schema;
  const where = search ? or(ilike(s.user.name, `%${escapeLike(search)}%`), ilike(s.user.email, `%${escapeLike(search)}%`)) : undefined;
  const [rows, [total]] = await Promise.all([
    db.select({
      id: s.user.id, name: s.user.name, email: s.user.email, role: s.user.role, createdAt: s.user.createdAt,
      xp: sql<number>`(select coalesce(sum(amount), 0)::int from xp_event where user_id = "user"."id")`,
      modules: sql<number>`(select count(*)::int from module_completion where user_id = "user"."id")`,
      lastActive: sql<string | null>`(select max(day)::text from daily_activity where user_id = "user"."id")`,
    }).from(s.user).where(where).orderBy(desc(s.user.createdAt)).limit(PAGE).offset((page - 1) * PAGE),
    db.select({ n: count() }).from(s.user).where(where),
  ]);
  return { rows, total: total?.n ?? 0, pageSize: PAGE };
}

export const setRole = (actor: Viewer, userId: string, role: Role) =>
  db.transaction(async (tx) => {
    // Locks all administrators, so two demotions at once cannot leave the platform without one.
    const admins = await tx.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.role, "admin")).for("update");
    const [before] = await tx.select().from(schema.user).where(eq(schema.user.id, userId)).for("update");
    if (!before) throw notFoundError("That user");
    if (before.role === "admin" && role !== "admin" && admins.length <= 1) throw new ApiError(409, "last_admin", "This is the only administrator. Promote someone else first.");
    if (before.role === role) return { id: userId, role };
    await tx.update(schema.user).set({ role }).where(eq(schema.user.id, userId));
    // Sessions read the role from the database on every request, so the change applies at once.
    await audit(tx, actor, "user.role", `user:${userId}`, { from: before.role, to: role });
    return { id: userId, role };
  });

/* ---------- Issues ---------- */
export const createIssue = async (actor: Viewer, input: { location: string; message: string }) => {
  const [row] = await db.insert(schema.issueReport).values({ userId: actor.id, ...input }).returning({ id: schema.issueReport.id });
  return { id: row!.id };
};

export const listIssues = (viewer: Viewer) =>
  // Instructors see the report but not who sent it.
  db.select({
    id: schema.issueReport.id, location: schema.issueReport.location, message: schema.issueReport.message, status: schema.issueReport.status, createdAt: schema.issueReport.createdAt,
    reporter: can(viewer.role, "users:read") ? schema.user.name : sql<string | null>`null`,
  }).from(schema.issueReport).leftJoin(schema.user, eq(schema.user.id, schema.issueReport.userId)).orderBy(sql`${schema.issueReport.status} = 'open' desc`, desc(schema.issueReport.createdAt)).limit(100);

export const setIssueStatus = (actor: Viewer, id: number, status: "open" | "resolved" | "dismissed") =>
  db.transaction(async (tx) => {
    const rows = await tx.update(schema.issueReport).set({ status, resolvedBy: status === "open" ? null : actor.id }).where(eq(schema.issueReport.id, id)).returning({ id: schema.issueReport.id });
    if (!rows.length) throw notFoundError("That report");
    await audit(tx, actor, "issue.status", `issue:${id}`, { to: status });
    return { id, status };
  });

/* ---------- Activity ---------- */
export async function getOverview() {
  const s = schema;
  const since = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
  const one = async (q: PromiseLike<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [users, active, completions, openIssues, errors, days, perModule] = await Promise.all([
    one(db.select({ n: count() }).from(s.user)),
    one(db.select({ n: sql<number>`count(distinct ${s.dailyActivity.userId})::int` }).from(s.dailyActivity).where(gte(s.dailyActivity.day, new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10)))),
    one(db.select({ n: count() }).from(s.moduleCompletion)),
    one(db.select({ n: count() }).from(s.issueReport).where(eq(s.issueReport.status, "open"))),
    one(db.select({ n: count() }).from(s.errorEvent).where(gte(s.errorEvent.createdAt, new Date(Date.now() - 86_400_000)))),
    db.select({ day: s.dailyActivity.day, learners: count(), lessons: sql<number>`sum(${s.dailyActivity.lessons})::int`, tasks: sql<number>`sum(${s.dailyActivity.tasks})::int` }).from(s.dailyActivity).where(gte(s.dailyActivity.day, since)).groupBy(s.dailyActivity.day).orderBy(asc(s.dailyActivity.day)),
    db.select({
      id: s.module.id, title: s.module.title, slug: s.module.slug,
      started: sql<number>`(select count(distinct lp.user_id)::int from lesson_progress lp join lesson l on l.id = lp.lesson_id where l.module_id = "module"."id")`,
      completed: sql<number>`(select count(*)::int from module_completion mc where mc.module_id = "module"."id")`,
      averageFinal: sql<number | null>`(select round(avg(a.score_percent))::int from quiz_attempt a join quiz q on q.id = a.quiz_id where q.module_id = "module"."id" and q.kind = 'final')`,
    }).from(s.module).orderBy(asc(s.module.position)),
  ]);
  return { users, active, completions, openIssues, errors, days, perModule };
}

export const listAudit = (limit = 100) =>
  db.select({ id: schema.auditLog.id, actorId: schema.auditLog.actorId, actor: schema.user.name, actorRole: schema.auditLog.actorRole, action: schema.auditLog.action, target: schema.auditLog.target, detail: schema.auditLog.detail, createdAt: schema.auditLog.createdAt })
    .from(schema.auditLog).leftJoin(schema.user, eq(schema.user.id, schema.auditLog.actorId)).orderBy(desc(schema.auditLog.id)).limit(limit);

export const listErrors = () => db.select().from(schema.errorEvent).orderBy(desc(schema.errorEvent.id)).limit(20);
