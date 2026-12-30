import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { courses, paths } from "@content/structure";
import { labs } from "@content/labs";
import { db, schema, type Tx } from "@/lib/db";
import { parseModule, type ParsedModule, type ParsedQuestion } from "./parse";

export function loadModules(dir = join(process.cwd(), "content/modules")): ParsedModule[] {
  const modules = readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => parseModule(readFileSync(join(dir, f), "utf8"), f));
  const slugs = new Set(modules.map((m) => m.slug));
  const problems: string[] = [];
  for (const m of modules) {
    if (!courses.some((c) => c.slug === m.course)) problems.push(`${m.slug}: unknown course ${m.course}`);
    for (const r of m.requires) if (!slugs.has(r)) problems.push(`${m.slug}: unknown prerequisite ${r}`);
    if (m.lessons.length < 3) problems.push(`${m.slug}: needs at least 3 lessons`);
    if (!m.lessons.some((l) => l.check.length)) problems.push(`${m.slug}: needs a knowledge check`);
    if (m.final.length < 5) problems.push(`${m.slug}: needs a final assessment with 5 or more questions`);
    if (!labs.some((l) => l.module === m.slug)) problems.push(`${m.slug}: needs a lab`);
  }
  for (const p of paths) for (const s of p.modules) if (!slugs.has(s)) problems.push(`path ${p.slug}: unknown module ${s}`);
  for (const l of labs) for (const s of [l.module, l.after]) if (s && !slugs.has(s)) problems.push(`lab ${l.slug}: unknown module ${s}`);
  const seen = new Set<string>();
  const visit = (slug: string, trail: string[]) => {
    if (trail.includes(slug)) problems.push(`prerequisite cycle: ${[...trail, slug].join(" > ")}`);
    else if (!seen.has(slug)) {
      modules.find((m) => m.slug === slug)?.requires.forEach((r) => visit(r, [...trail, slug]));
      seen.add(slug);
    }
  };
  slugs.forEach((s) => visit(s, []));
  if (problems.length) throw new Error(`Content problems:\n- ${problems.join("\n- ")}`);
  return modules;
}

async function writeQuestions(tx: Tx, quizId: number, questions: ParsedQuestion[]) {
  await tx.delete(schema.question).where(eq(schema.question.quizId, quizId));
  if (questions.length) await tx.insert(schema.question).values(questions.map((q, position) => ({ quizId, position, ...q })));
}

/**
 * Loads the curriculum from the repository. By default it only adds what is missing, so edits made in
 * the admin panel survive a redeploy. With `overwrite`, repository content replaces edited content.
 * Learner progress is kept in both cases, because rows are updated in place.
 */
export async function syncContent({ overwrite = false } = {}) {
  const modules = loadModules();
  const s = schema;
  const added = { courses: 0, modules: 0, lessons: 0 };
  await db.transaction(async (tx) => {
    const courseIds = new Map<string, number>();
    for (const [position, c] of courses.entries()) {
      const [existing] = await tx.select().from(s.course).where(eq(s.course.slug, c.slug));
      if (!existing) {
        const [row] = await tx.insert(s.course).values({ ...c, position, published: true }).returning();
        courseIds.set(c.slug, row!.id);
        added.courses++;
      } else {
        courseIds.set(c.slug, existing.id);
        if (overwrite) await tx.update(s.course).set({ ...c, position }).where(eq(s.course.id, existing.id));
      }
    }

    const moduleIds = new Map<string, number>();
    const fresh = new Set<string>();
    for (const [position, m] of modules.entries()) {
      const values = { courseId: courseIds.get(m.course)!, slug: m.slug, title: m.title, summary: m.summary, overview: m.overview, level: m.level, minutes: m.minutes, objectives: m.objectives, position };
      const [existing] = await tx.select().from(s.module).where(eq(s.module.slug, m.slug));
      let id = existing?.id;
      if (id === undefined) {
        id = (await tx.insert(s.module).values({ ...values, published: true }).returning())[0]!.id;
        fresh.add(m.slug);
        added.modules++;
      } else if (overwrite) await tx.update(s.module).set(values).where(eq(s.module.id, id));
      moduleIds.set(m.slug, id);
      if (existing && !overwrite) continue;

      for (const [p, l] of m.lessons.entries()) {
        const lessonValues = { moduleId: id, slug: l.slug, title: l.title, objectives: l.objectives, body: l.body, minutes: l.minutes, position: p };
        const [row] = await tx.insert(s.lesson).values(lessonValues).onConflictDoUpdate({ target: [s.lesson.moduleId, s.lesson.slug], set: lessonValues }).returning();
        added.lessons++;
        if (l.check.length) {
          const [quiz] = await tx.insert(s.quiz).values({ moduleId: id, lessonId: row!.id, kind: "check", title: `${l.title}: knowledge check`, passPercent: 100 }).onConflictDoUpdate({ target: s.quiz.lessonId, set: { title: `${l.title}: knowledge check` } }).returning();
          await writeQuestions(tx, quiz!.id, l.check);
        }
      }
      const finals = await tx.select().from(s.quiz).where(eq(s.quiz.moduleId, id));
      const final = finals.find((q) => q.kind === "final") ?? (await tx.insert(s.quiz).values({ moduleId: id, kind: "final", title: `${m.title}: final assessment`, passPercent: 75 }).returning())[0]!;
      await writeQuestions(tx, final.id, m.final);
    }

    for (const m of modules) {
      if (!fresh.has(m.slug) && !overwrite) continue;
      const moduleId = moduleIds.get(m.slug)!;
      await tx.delete(s.modulePrerequisite).where(eq(s.modulePrerequisite.moduleId, moduleId));
      if (m.requires.length) await tx.insert(s.modulePrerequisite).values(m.requires.map((r) => ({ moduleId, requiresId: moduleIds.get(r)! })));
    }
    for (const [position, { modules: list, ...p }] of paths.entries()) {
      const [row] = await tx.insert(s.learningPath).values({ ...p, position }).onConflictDoUpdate({ target: s.learningPath.slug, set: { ...p, position } }).returning();
      await tx.delete(s.pathModule).where(eq(s.pathModule.pathId, row!.id));
      await tx.insert(s.pathModule).values(list.map((slug, i) => ({ pathId: row!.id, moduleId: moduleIds.get(slug)!, position: i })));
    }
  });
  return added;
}
