import { and, eq, sql } from "drizzle-orm";
import { notFoundError } from "@/lib/api/errors";
import { db, lockLearner, schema } from "@/lib/db";
import { labs } from "@content/labs";
import { gradeTask, type Submission } from "@/lib/sim/grade";
import { publicTask, type Lab, type PublicLab } from "@/lib/sim/lab";
import { getModuleStates, labUnlocked, requireLab, type Viewer } from "./curriculum";
import { recordWork, settle, XP, type Outcome } from "./progress";

export type LabState = { solved: string[]; hints: string[]; attempts: number; completed: boolean };
export type LabView = { lab: PublicLab; state: LabState; debrief: string | null; moduleTitle: string | null };

function toPublic(lab: Lab, state: LabState): PublicLab {
  const { slug, title, summary, level, minutes, category, module, after, brief, workspaces } = lab;
  return {
    slug, title, summary, level, minutes, category, module, after, brief, workspaces,
    tasks: lab.tasks.map((t) => publicTask(t, { hint: state.hints.includes(t.id), explanation: state.solved.includes(t.id) })),
  };
}

async function readState(userId: string, slug: string): Promise<LabState> {
  const [row] = await db.select().from(schema.labProgress).where(and(eq(schema.labProgress.userId, userId), eq(schema.labProgress.labSlug, slug)));
  return { solved: row?.solvedTasks ?? [], hints: row?.revealedHints ?? [], attempts: row?.attempts ?? 0, completed: Boolean(row?.completedAt) };
}

export async function getLabView(viewer: Viewer, slug: string): Promise<LabView> {
  const { lab, states } = await requireLab(viewer, slug);
  const state = await readState(viewer.id, slug);
  return { lab: toPublic(lab, state), state, debrief: state.completed ? lab.debrief : null, moduleTitle: states.find((m) => m.slug === lab.module)?.title ?? null };
}

export type SubmitResult = { right: boolean; explanation?: string; state: LabState; debrief: string | null; outcome: Outcome | null };

export async function submitTask(viewer: Viewer, slug: string, taskId: string, submission: Submission): Promise<SubmitResult> {
  const { lab, states } = await requireLab(viewer, slug);
  const task = lab.tasks.find((t) => t.id === taskId);
  if (!task) throw notFoundError("That task");
  const right = gradeTask(lab, task, submission);
  const t = schema.labProgress;

  return db.transaction(async (tx) => {
    await lockLearner(tx, viewer.id);
    const [row] = await tx.insert(t).values({ userId: viewer.id, labSlug: slug, attempts: 1 }).onConflictDoUpdate({ target: [t.userId, t.labSlug], set: { attempts: sql`${t.attempts} + 1` } }).returning();
    const solved = new Set(row!.solvedTasks);
    const wasDone = Boolean(row!.completedAt);
    const base = { hints: row!.revealedHints, attempts: row!.attempts };
    if (!right) return { right, state: { ...base, solved: [...solved], completed: wasDone }, debrief: null, outcome: null };

    solved.add(taskId);
    const completed = wasDone || lab.tasks.every((x) => solved.has(x.id));
    await tx.update(t).set({ solvedTasks: [...solved], completedAt: completed ? (row!.completedAt ?? new Date()) : null }).where(and(eq(t.userId, viewer.id), eq(t.labSlug, slug)));
    const hinted = row!.revealedHints.includes(taskId);
    let xp = await recordWork(tx, viewer.id, { source: `task:${slug}:${taskId}`, label: lab.title, amount: hinted ? XP.taskWithHint : XP.task, tasks: 1, minutes: Math.max(1, Math.round(lab.minutes / lab.tasks.length)) });
    const moduleId = states.find((m) => m.slug === lab.module)?.id ?? null;
    let outcome: Outcome = { xp, moduleCompleted: null, achievements: [] };
    if (completed && !wasDone) {
      outcome = await settle(tx, viewer, moduleId, xp);
      xp = outcome.xp;
    }
    return { right, explanation: task.explanation, state: { ...base, solved: [...solved], completed }, debrief: completed ? lab.debrief : null, outcome };
  });
}

export async function revealHint(viewer: Viewer, slug: string, taskId: string): Promise<{ hint: string }> {
  const { lab } = await requireLab(viewer, slug);
  const task = lab.tasks.find((x) => x.id === taskId);
  if (!task) throw notFoundError("That task");
  const t = schema.labProgress;
  await db.transaction(async (tx) => {
    await tx.insert(t).values({ userId: viewer.id, labSlug: slug }).onConflictDoNothing();
    const [row] = await tx.select().from(t).where(and(eq(t.userId, viewer.id), eq(t.labSlug, slug))).for("update");
    if (row!.revealedHints.includes(taskId) || row!.solvedTasks.includes(taskId)) return;
    await tx.update(t).set({ revealedHints: [...row!.revealedHints, taskId] }).where(and(eq(t.userId, viewer.id), eq(t.labSlug, slug)));
  });
  return { hint: task.hint };
}

/** Catalogue data only: no tasks, no evidence, no answers. */
export async function listLabs(viewer: Viewer) {
  const [states, rows] = await Promise.all([getModuleStates(viewer), db.select().from(schema.labProgress).where(eq(schema.labProgress.userId, viewer.id))]);
  return labs.map((lab) => {
    const row = rows.find((r) => r.labSlug === lab.slug);
    const gate = states.find((m) => m.slug === (lab.module ?? lab.after));
    return {
      slug: lab.slug, title: lab.title, summary: lab.summary, level: lab.level, minutes: lab.minutes, category: lab.category, challenge: lab.module === null,
      tasks: lab.tasks.length, solved: row?.solvedTasks.length ?? 0, completed: Boolean(row?.completedAt), unlocked: labUnlocked(lab, states, viewer), gate: gate?.title ?? null, module: lab.module,
    };
  });
}
