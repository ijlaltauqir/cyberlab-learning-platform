import { and, asc, eq, isNotNull } from "drizzle-orm";
import { can, type Role } from "@/lib/auth/permissions";
import { lockedError, notFoundError } from "@/lib/api/errors";
import { db, gather, schema, type Queryable } from "@/lib/db";
import { labs, findLab } from "@content/labs";
import type { Lab, Level } from "@/lib/sim/lab";

export type Viewer = { id: string; role: Role };

export type ModuleState = {
  id: number; slug: string; title: string; summary: string; level: Level; minutes: number; published: boolean;
  course: { slug: string; title: string; category: string };
  requires: { slug: string; title: string; completed: boolean }[];
  lessons: { id: number; slug: string; title: string; minutes: number; done: boolean }[];
  labs: { slug: string; title: string; minutes: number; category: string; done: boolean }[];
  final: { id: number; passed: boolean; best: number | null } | null;
  completed: boolean; completedAt: Date | null; certificate: string | null;
  unlocked: boolean; percent: number;
};

/**
 * The single source of truth for "what can this person open, and how far are they?".
 * Pages, endpoints and grading all go through it, so a lock cannot be skipped by calling the API.
 */
export async function getModuleStates(viewer: Viewer, q: Queryable = db): Promise<ModuleState[]> {
  const s = schema;
  const preview = can(viewer.role, "content:preview");
  const [modules, prerequisites, lessons, finals, lessonDone, attempts, labDone, completions] = await gather(
    q,
    () => q.select({ module: s.module, course: s.course }).from(s.module).innerJoin(s.course, eq(s.module.courseId, s.course.id)).orderBy(asc(s.course.position), asc(s.module.position), asc(s.module.id)),
    () => q.select().from(s.modulePrerequisite),
    () => q.select({ id: s.lesson.id, moduleId: s.lesson.moduleId, slug: s.lesson.slug, title: s.lesson.title, minutes: s.lesson.minutes }).from(s.lesson).where(eq(s.lesson.published, true)).orderBy(asc(s.lesson.position), asc(s.lesson.id)),
    () => q.select({ id: s.quiz.id, moduleId: s.quiz.moduleId }).from(s.quiz).where(eq(s.quiz.kind, "final")).orderBy(asc(s.quiz.id)),
    () => q.select({ lessonId: s.lessonProgress.lessonId }).from(s.lessonProgress).where(and(eq(s.lessonProgress.userId, viewer.id), isNotNull(s.lessonProgress.completedAt))),
    () => q.select({ quizId: s.quizAttempt.quizId, passed: s.quizAttempt.passed, score: s.quizAttempt.scorePercent }).from(s.quizAttempt).where(eq(s.quizAttempt.userId, viewer.id)),
    () => q.select({ slug: s.labProgress.labSlug }).from(s.labProgress).where(and(eq(s.labProgress.userId, viewer.id), isNotNull(s.labProgress.completedAt))),
    () => q.select().from(s.moduleCompletion).where(eq(s.moduleCompletion.userId, viewer.id)),
  );

  const doneLessons = new Set(lessonDone.map((r) => r.lessonId));
  const doneLabs = new Set(labDone.map((r) => r.slug));
  const completionByModule = new Map(completions.map((c) => [c.moduleId, c]));
  const visible = modules.filter(({ module, course }) => preview || (module.published && course.published));
  const byId = new Map(visible.map((m) => [m.module.id, m.module]));

  return visible.map(({ module: m, course }) => {
    const completion = completionByModule.get(m.id);
    const requires = prerequisites.filter((p) => p.moduleId === m.id && byId.has(p.requiresId)).map((p) => {
      const r = byId.get(p.requiresId)!;
      return { slug: r.slug, title: r.title, completed: completionByModule.has(r.id) };
    });
    const moduleLessons = lessons.filter((l) => l.moduleId === m.id).map(({ id, slug, title, minutes }) => ({ id, slug, title, minutes, done: doneLessons.has(id) }));
    const moduleLabs = labs.filter((l) => l.module === m.slug).map(({ slug, title, minutes, category }) => ({ slug, title, minutes, category, done: doneLabs.has(slug) }));
    const finalQuiz = finals.find((f) => f.moduleId === m.id);
    const tries = finalQuiz ? attempts.filter((a) => a.quizId === finalQuiz.id) : [];
    const final = finalQuiz ? { id: finalQuiz.id, passed: tries.some((t) => t.passed), best: tries.length ? Math.max(...tries.map((t) => t.score)) : null } : null;
    const steps = [...moduleLessons.map((l) => l.done), ...moduleLabs.map((l) => l.done), ...(final ? [final.passed] : [])];
    return {
      id: m.id, slug: m.slug, title: m.title, summary: m.summary, level: m.level, minutes: m.minutes, published: m.published && course.published,
      course: { slug: course.slug, title: course.title, category: course.category }, requires, lessons: moduleLessons, labs: moduleLabs, final,
      completed: Boolean(completion), completedAt: completion?.completedAt ?? null, certificate: completion?.certificateCode ?? null,
      unlocked: preview || requires.every((r) => r.completed),
      percent: completion ? 100 : steps.length ? Math.round((steps.filter(Boolean).length / steps.length) * 100) : 0,
    };
  });
}

/** Everything a module needs is done. Empty modules never count as complete. */
export function isFinished(m: ModuleState): boolean {
  return m.lessons.length > 0 && m.lessons.every((l) => l.done) && m.labs.every((l) => l.done) && (!m.final || m.final.passed);
}

export async function requireModule(viewer: Viewer, match: { id: number } | { slug: string }, q: Queryable = db): Promise<ModuleState> {
  const found = (await getModuleStates(viewer, q)).find((m) => ("id" in match ? m.id === match.id : m.slug === match.slug));
  if (!found) throw notFoundError("That module");
  if (!found.unlocked) throw lockedError();
  return found;
}

export function labUnlocked(lab: Lab, states: ModuleState[], viewer: Viewer): boolean {
  if (can(viewer.role, "content:preview")) return true;
  if (lab.module) return states.find((m) => m.slug === lab.module)?.unlocked ?? false;
  if (!lab.after) return true;
  return states.find((m) => m.slug === lab.after)?.completed ?? false;
}

export async function requireLab(viewer: Viewer, slug: string): Promise<{ lab: Lab; states: ModuleState[] }> {
  const lab = findLab(slug);
  if (!lab) throw notFoundError("That lab");
  const states = await getModuleStates(viewer);
  if (!labUnlocked(lab, states, viewer)) throw lockedError();
  return { lab, states };
}

export async function getPaths(states: ModuleState[]) {
  const [paths, links] = await Promise.all([
    db.select().from(schema.learningPath).orderBy(asc(schema.learningPath.position)),
    db.select().from(schema.pathModule).orderBy(asc(schema.pathModule.position)),
  ]);
  return paths.map((p) => {
    const modules = links.filter((l) => l.pathId === p.id).flatMap((l) => states.find((m) => m.id === l.moduleId) ?? []);
    const total = modules.reduce((n, m) => n + m.percent, 0);
    return { ...p, modules, percent: modules.length ? Math.round(total / modules.length) : 0, minutes: modules.reduce((n, m) => n + m.minutes, 0) };
  });
}

export type Step = { href: string; title: string; kind: "lesson" | "lab" | "final"; module: string; minutes: number };

/** The next unfinished thing: first in the chosen path, then anywhere that is open. */
export function nextStep(ordered: ModuleState[]): Step | null {
  const open = ordered.filter((m) => m.unlocked && !m.completed);
  const started = open.filter((m) => m.percent > 0);
  for (const m of [...started, ...open]) {
    const lesson = m.lessons.find((l) => !l.done);
    if (lesson) return { href: `/modules/${m.slug}/${lesson.slug}`, title: lesson.title, kind: "lesson", module: m.title, minutes: lesson.minutes };
    const lab = m.labs.find((l) => !l.done);
    if (lab) return { href: `/labs/${lab.slug}`, title: lab.title, kind: "lab", module: m.title, minutes: lab.minutes };
    if (m.final && !m.final.passed) return { href: `/modules/${m.slug}/final`, title: `${m.title}: final assessment`, kind: "final", module: m.title, minutes: 15 };
  }
  return null;
}
