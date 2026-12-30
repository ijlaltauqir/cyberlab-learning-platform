import { asc, eq } from "drizzle-orm";
import { ApiError, notFoundError } from "@/lib/api/errors";
import { db, lockLearner, schema } from "@/lib/db";
import { consume } from "@/lib/security/rate-limit";
import { requireModule, type ModuleState, type Viewer } from "./curriculum";
import { finishLesson, recordWork, settle, XP, type Outcome } from "./progress";

export type PublicQuestion = { id: number; prompt: string; multiple: boolean; options: { id: string; text: string }[] };
export type PublicQuiz = { id: number; kind: "check" | "final"; title: string; passPercent: number; questions: PublicQuestion[] };

export type QuizResult = {
  scorePercent: number; passed: boolean; outcome: Outcome | null;
  questions: { id: number; right: boolean; correct?: string[]; explanation?: string }[];
};

async function open(viewer: Viewer, quizId: number) {
  const [quiz] = await db.select().from(schema.quiz).where(eq(schema.quiz.id, quizId));
  if (!quiz) throw notFoundError("That quiz");
  const owner = await requireModule(viewer, { id: quiz.moduleId });
  const questions = await db.select().from(schema.question).where(eq(schema.question.quizId, quizId)).orderBy(asc(schema.question.position), asc(schema.question.id));
  if (!questions.length) throw notFoundError("That quiz");
  return { quiz, owner, questions };
}

export function finalReady(module: ModuleState): boolean {
  return module.lessons.every((l) => l.done);
}

/** Questions without their answers. */
export async function getQuiz(viewer: Viewer, quizId: number): Promise<PublicQuiz> {
  const { quiz, questions } = await open(viewer, quizId);
  return {
    id: quiz.id, kind: quiz.kind, title: quiz.title, passPercent: quiz.passPercent,
    questions: questions.map((q) => ({ id: q.id, prompt: q.prompt, multiple: q.correct.length > 1, options: q.options })),
  };
}

export async function submitQuiz(viewer: Viewer, quizId: number, answers: Record<string, string[]>): Promise<QuizResult> {
  const { quiz, owner, questions } = await open(viewer, quizId);
  if (quiz.kind === "final") {
    if (!finalReady(owner) && viewer.role === "student") throw new ApiError(409, "lessons_first", "Complete the lessons before the final assessment.");
    const usage = await consume(`final:${viewer.id}:${quizId}`, { window: 3600, max: 6 });
    if (!usage.allowed) throw new ApiError(429, "rate_limited", "You have used 6 attempts this hour. Review the lessons and come back later.", { "Retry-After": String(usage.retryAfter) });
  }
  for (const q of questions) if (!answers[q.id]?.length) throw new ApiError(400, "incomplete", "Answer every question first.");

  const marked = questions.map((q) => {
    const given = new Set(answers[q.id]);
    return { q, right: given.size === q.correct.length && q.correct.every((c) => given.has(c)) };
  });
  const scorePercent = Math.round((marked.filter((m) => m.right).length / marked.length) * 100);
  const passed = scorePercent >= quiz.passPercent;

  const outcome = await db.transaction(async (tx) => {
    await lockLearner(tx, viewer.id);
    // Store only the known questions, never extra keys from the request.
    const stored = Object.fromEntries(questions.map((q) => [q.id, (answers[q.id] ?? []).slice(0, 8)]));
    await tx.insert(schema.quizAttempt).values({ userId: viewer.id, quizId, scorePercent, passed, answers: stored });
    if (!passed) return null;
    if (quiz.kind === "final") {
      const xp = await recordWork(tx, viewer.id, { source: `final:${quizId}`, label: quiz.title, amount: XP.final, quizzes: 1, minutes: 15 });
      return settle(tx, viewer, quiz.moduleId, xp);
    }
    if (quiz.lessonId === null) return settle(tx, viewer, quiz.moduleId, 0);
    const [lesson] = await tx.select().from(schema.lesson).where(eq(schema.lesson.id, quiz.lessonId));
    return lesson ? finishLesson(tx, viewer, lesson) : null;
  });

  // A failed final shows which questions were wrong but not the answers, so a retake still means something.
  const reveal = quiz.kind === "check" || passed;
  return {
    scorePercent, passed, outcome,
    questions: marked.map(({ q, right }) => ({ id: q.id, right, ...(reveal ? { correct: q.correct, explanation: q.explanation } : {}) })),
  };
}
