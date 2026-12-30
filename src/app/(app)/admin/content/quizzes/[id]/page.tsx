import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizEditor, type QuizDraft } from "@/components/admin/editor";
import { PageHead } from "@/components/ui";
import { editorId, queryId } from "@/lib/api/editor-page";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Edit quiz" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ module?: string; lesson?: string }> }) {
  const user = await requirePermission("content:write");
  const s = schema;
  const id = editorId((await params).id);
  let initial: QuizDraft;
  if (id !== null) {
    const [quiz] = await db.select().from(s.quiz).where(eq(s.quiz.id, id));
    if (!quiz) notFound();
    const questions = await db.select().from(s.question).where(eq(s.question.quizId, id)).orderBy(asc(s.question.position));
    initial = { moduleId: quiz.moduleId, lessonId: quiz.lessonId, kind: quiz.kind, title: quiz.title, passPercent: quiz.passPercent, questions: questions.map(({ prompt, options, correct, explanation }) => ({ prompt, options, correct, explanation })) };
  } else {
    const query = await searchParams;
    const moduleId = queryId(query.module);
    const lessonId = queryId(query.lesson);
    const [parent] = moduleId === null ? [] : await db.select({ title: s.module.title }).from(s.module).where(eq(s.module.id, moduleId));
    if (!parent) notFound();
    const [lesson] = lessonId === null ? [] : await db.select({ title: s.lesson.title }).from(s.lesson).where(eq(s.lesson.id, lessonId));
    initial = { moduleId: moduleId!, lessonId: lesson ? lessonId : null, kind: lesson ? "check" : "final", title: lesson ? `${lesson.title}: knowledge check` : `${parent.title}: final assessment`, passPercent: lesson ? 100 : 75, questions: [] };
  }
  return <div className="max-w-3xl"><PageHead title={initial.kind === "check" ? "Knowledge check" : "Final assessment"} /><QuizEditor id={id} initial={initial} canDelete={can(user.role, "content:delete")} /></div>;
}
