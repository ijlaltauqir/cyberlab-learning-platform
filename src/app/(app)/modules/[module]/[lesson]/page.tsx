import { and, eq } from "drizzle-orm";
import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookmarkButton, CompleteButton, ReportIssue } from "@/components/learn/actions";
import { Locked } from "@/components/learn/pieces";
import { Quiz } from "@/components/learn/quiz";
import { Markdown } from "@/components/markdown";
import { cx, LinkButton, Notice } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { getModuleStates, nextStep } from "@/lib/services/curriculum";
import { viewLesson } from "@/lib/services/progress";
import { getQuiz } from "@/lib/services/quizzes";

type Props = { params: Promise<{ module: string; lesson: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const [row] = await db.select({ title: schema.lesson.title }).from(schema.lesson).innerJoin(schema.module, eq(schema.module.id, schema.lesson.moduleId)).where(and(eq(schema.module.slug, p.module), eq(schema.lesson.slug, p.lesson)));
  return { title: row?.title ?? "Lesson" };
}

export default async function LessonPage({ params }: Props) {
  const user = await requireUser();
  const p = await params;
  const m = (await getModuleStates(user)).find((x) => x.slug === p.module);
  const index = m?.lessons.findIndex((l) => l.slug === p.lesson) ?? -1;
  if (!m || index < 0) notFound();
  if (!m.unlocked) return <Locked title={m.title} requires={m.requires} />;
  const state = m.lessons[index]!;
  const [[lesson], [check], [mark]] = await Promise.all([
    db.select().from(schema.lesson).where(eq(schema.lesson.id, state.id)),
    db.select({ id: schema.quiz.id }).from(schema.quiz).where(eq(schema.quiz.lessonId, state.id)),
    db.select().from(schema.bookmark).where(and(eq(schema.bookmark.userId, user.id), eq(schema.bookmark.lessonId, state.id))),
    viewLesson(user, state.id),
  ]);
  if (!lesson) notFound();
  const quiz = check ? await getQuiz(user, check.id) : null;
  const following = m.lessons[index + 1];
  const step = nextStep([m]);
  const onward = following ? { href: `/modules/${m.slug}/${following.slug}`, label: `Next lesson: ${following.title}` } : step ? { href: step.href, label: `Next: ${step.title}` } : { href: `/modules/${m.slug}`, label: "Back to the module" };

  return (
    <div className="grid gap-x-14 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <article className="min-w-0">
        <p className="text-muted"><Link href={`/modules/${m.slug}`} className="hover:text-ink">{m.title}</Link></p>
        <h1 className="mt-1 max-w-3xl text-[2rem] sm:text-[2.4rem]">{lesson.title}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1"><span className="mr-2 text-sm text-muted">Lesson {index + 1} of {m.lessons.length}, {lesson.minutes} min</span><BookmarkButton lessonId={lesson.id} initial={Boolean(mark)} /><ReportIssue /></div>
        {lesson.objectives.length ? <div className="my-8 max-w-[70ch] rounded-panel bg-card px-5 py-4"><h2 className="text-base">After this lesson you can</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-soft">{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul></div> : null}
        <Markdown>{lesson.body}</Markdown>
        <section aria-labelledby="check-title" className="mt-14 max-w-[70ch] border-t border-edge pt-8">
          <h2 id="check-title" className="mb-5 text-2xl">{quiz ? "Check what you learned" : "Finish the lesson"}</h2>
          {state.done ? <Notice tone="good" className="mb-6"><Check aria-hidden className="mr-2 inline size-4 text-accent" strokeWidth={3} />Lesson complete. <Link className="underline underline-offset-4" href={onward.href}>{onward.label}</Link></Notice> : null}
          {quiz ? <Quiz key={quiz.id} quiz={quiz} onPassLabel={<LinkButton look="primary" href={onward.href}>{onward.label}</LinkButton>} /> : state.done ? null : <CompleteButton lessonId={lesson.id} />}
        </section>
      </article>
      <nav aria-label="Lessons in this module" className="hidden xl:block">
        <div className="sticky top-24">
          <p className="mb-2 text-sm text-muted">In this module</p>
          <ol className="space-y-0.5">{m.lessons.map((l) => <li key={l.id}><Link href={`/modules/${m.slug}/${l.slug}`} aria-current={l.id === state.id ? "page" : undefined} className={cx("flex items-start gap-2.5 rounded-control px-3 py-2 text-[0.92rem] leading-snug", l.id === state.id ? "bg-card text-ink" : "text-muted hover:text-ink")}>{l.done ? <Check aria-label="Done" className="mt-0.5 size-3.5 shrink-0 text-accent" strokeWidth={3} /> : <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-edge" />}{l.title}</Link></li>)}</ol>
        </div>
      </nav>
    </div>
  );
}
