import { and, desc, eq, sql } from "drizzle-orm";
import { ApiError, notFoundError } from "@/lib/api/errors";
import { db, gather, lockLearner, schema, type Queryable, type Tx } from "@/lib/db";
import { findLab } from "@content/labs";
import { achievements, earned, streaks, utcDay, type LearnerStats } from "./achievements";
import { getModuleStates, isFinished, requireModule, type ModuleState, type Viewer } from "./curriculum";

export const XP = { lesson: 20, task: 15, taskWithHint: 10, final: 100, module: 50 } as const;

type Work = { source: string; label: string; amount: number; lessons?: number; tasks?: number; quizzes?: number; minutes?: number };

/** Adds XP and today's activity once per source. Repeating the same work changes nothing. */
export async function recordWork(tx: Tx, userId: string, work: Work): Promise<number> {
  const inserted = await tx.insert(schema.xpEvent).values({ userId, source: work.source, label: work.label, amount: work.amount }).onConflictDoNothing().returning({ id: schema.xpEvent.id });
  if (!inserted.length) return 0;
  const t = schema.dailyActivity;
  const row = { lessons: work.lessons ?? 0, tasks: work.tasks ?? 0, quizzes: work.quizzes ?? 0, minutes: work.minutes ?? 0 };
  await tx.insert(t).values({ userId, day: utcDay(), ...row }).onConflictDoUpdate({
    target: [t.userId, t.day],
    set: { lessons: sql`${t.lessons} + ${row.lessons}`, tasks: sql`${t.tasks} + ${row.tasks}`, quizzes: sql`${t.quizzes} + ${row.quizzes}`, minutes: sql`${t.minutes} + ${row.minutes}` },
  });
  return work.amount;
}

export type Outcome = { xp: number; moduleCompleted: string | null; achievements: { id: string; title: string }[] };

/** Call at the end of every unit of work: closes the module when it is finished and grants achievements. */
export async function settle(tx: Tx, viewer: Viewer, moduleId: number | null, xp: number): Promise<Outcome> {
  let moduleCompleted: string | null = null;
  const states = await getModuleStates(viewer, tx);
  if (moduleId !== null) {
    const m = states.find((x) => x.id === moduleId);
    if (m && !m.completed && isFinished(m)) {
      const rows = await tx.insert(schema.moduleCompletion).values({ userId: viewer.id, moduleId }).onConflictDoNothing().returning({ id: schema.moduleCompletion.moduleId });
      if (rows.length) {
        xp += await recordWork(tx, viewer.id, { source: `module:${moduleId}`, label: `Completed ${m.title}`, amount: XP.module });
        moduleCompleted = m.title;
        m.completed = true;
      }
    }
  }
  const stats = await getStats(viewer.id, states, tx);
  const ids = earned(stats);
  const fresh = ids.length ? await tx.insert(schema.userAchievement).values(ids.map((achievement) => ({ userId: viewer.id, achievement }))).onConflictDoNothing().returning({ id: schema.userAchievement.achievement }) : [];
  return { xp, moduleCompleted, achievements: fresh.map(({ id }) => ({ id, title: achievements.find((a) => a.id === id)?.title ?? id })) };
}

export async function getStats(userId: string, states: ModuleState[], q: Queryable = db): Promise<LearnerStats> {
  const s = schema;
  const [xpRow, labRows, days, finals, links] = await gather(
    q,
    () => q.select({ total: sql<number>`coalesce(sum(${s.xpEvent.amount}), 0)::int` }).from(s.xpEvent).where(eq(s.xpEvent.userId, userId)),
    () => q.select().from(s.labProgress).where(eq(s.labProgress.userId, userId)),
    () => q.select().from(s.dailyActivity).where(eq(s.dailyActivity.userId, userId)),
    () => q.selectDistinct({ quizId: s.quizAttempt.quizId }).from(s.quizAttempt).innerJoin(s.quiz, eq(s.quiz.id, s.quizAttempt.quizId)).where(and(eq(s.quizAttempt.userId, userId), eq(s.quiz.kind, "final"), eq(s.quizAttempt.scorePercent, 100))),
    () => q.select().from(s.pathModule),
  );
  const doneLabs = labRows.filter((l) => l.completedAt && findLab(l.labSlug));
  const completed = new Set(states.filter((m) => m.completed).map((m) => m.id));
  const pathIds = [...new Set(links.map((l) => l.pathId))];
  const streak = streaks(days.map((d) => d.day));
  return {
    xp: xpRow[0]?.total ?? 0,
    lessons: states.reduce((n, m) => n + m.lessons.filter((l) => l.done).length, 0),
    labs: doneLabs.filter((l) => findLab(l.labSlug)!.module).length,
    challenges: doneLabs.filter((l) => !findLab(l.labSlug)!.module).length,
    cleanLabs: doneLabs.filter((l) => l.revealedHints.length === 0).length,
    modules: completed.size, totalModules: states.filter((m) => m.published).length, perfectFinals: finals.length,
    currentStreak: streak.current, longestStreak: streak.longest,
    paths: pathIds.filter((id) => links.filter((l) => l.pathId === id).every((l) => completed.has(l.moduleId))).length,
    activeDays: days.length, minutes: days.reduce((n, d) => n + d.minutes, 0), tasks: days.reduce((n, d) => n + d.tasks, 0),
  };
}

export async function viewLesson(viewer: Viewer, lessonId: number) {
  await db.insert(schema.lessonProgress).values({ userId: viewer.id, lessonId }).onConflictDoUpdate({
    target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId], set: { lastViewedAt: new Date() },
  });
}

/** Marks a lesson done. If it has a knowledge check, a passed attempt must already exist. */
export async function completeLesson(viewer: Viewer, lessonId: number): Promise<Outcome> {
  const [lesson] = await db.select().from(schema.lesson).where(eq(schema.lesson.id, lessonId));
  if (!lesson || !lesson.published) throw notFoundError("That lesson");
  await requireModule(viewer, { id: lesson.moduleId });
  return db.transaction(async (tx) => {
    await lockLearner(tx, viewer.id);
    const [check] = await tx.select({ id: schema.quiz.id }).from(schema.quiz).where(eq(schema.quiz.lessonId, lessonId));
    if (check) {
      const [passed] = await tx.select({ id: schema.quizAttempt.id }).from(schema.quizAttempt).where(and(eq(schema.quizAttempt.userId, viewer.id), eq(schema.quizAttempt.quizId, check.id), eq(schema.quizAttempt.passed, true))).limit(1);
      if (!passed) throw new ApiError(409, "check_required", "Pass the knowledge check to complete this lesson.");
    }
    return finishLesson(tx, viewer, lesson);
  });
}

export async function finishLesson(tx: Tx, viewer: Viewer, lesson: { id: number; moduleId: number; title: string; minutes: number }): Promise<Outcome> {
  const t = schema.lessonProgress;
  await tx.insert(t).values({ userId: viewer.id, lessonId: lesson.id, completedAt: new Date() }).onConflictDoUpdate({
    target: [t.userId, t.lessonId], set: { completedAt: sql`coalesce(${t.completedAt}, now())`, lastViewedAt: new Date() },
  });
  const xp = await recordWork(tx, viewer.id, { source: `lesson:${lesson.id}`, label: lesson.title, amount: XP.lesson, lessons: 1, minutes: lesson.minutes });
  return settle(tx, viewer, lesson.moduleId, xp);
}

export async function toggleBookmark(viewer: Viewer, lessonId: number, on: boolean) {
  const [lesson] = await db.select({ moduleId: schema.lesson.moduleId }).from(schema.lesson).where(eq(schema.lesson.id, lessonId));
  if (!lesson) throw notFoundError("That lesson");
  await requireModule(viewer, { id: lesson.moduleId });
  const t = schema.bookmark;
  if (on) await db.insert(t).values({ userId: viewer.id, lessonId }).onConflictDoNothing();
  else await db.delete(t).where(and(eq(t.userId, viewer.id), eq(t.lessonId, lessonId)));
  return { bookmarked: on };
}

export const getActivity = (userId: string) => db.select().from(schema.dailyActivity).where(eq(schema.dailyActivity.userId, userId)).orderBy(desc(schema.dailyActivity.day)).limit(120);
export const getXpEvents = (userId: string, limit = 30) => db.select().from(schema.xpEvent).where(eq(schema.xpEvent.userId, userId)).orderBy(desc(schema.xpEvent.createdAt), desc(schema.xpEvent.id)).limit(limit);
export const getEarned = (userId: string) => db.select().from(schema.userAchievement).where(eq(schema.userAchievement.userId, userId)).orderBy(desc(schema.userAchievement.earnedAt));

/** Closes modules that became finished without learner input, for example after an editor removed a lesson. */
export async function reconcile(viewer: Viewer, m: ModuleState): Promise<boolean> {
  if (m.completed || !m.unlocked || !isFinished(m)) return false;
  await db.transaction(async (tx) => {
    await lockLearner(tx, viewer.id);
    await settle(tx, viewer, m.id, 0);
  });
  return true;
}
