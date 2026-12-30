import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Locked } from "@/components/learn/pieces";
import { Quiz } from "@/components/learn/quiz";
import { Empty, LinkButton, Notice, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getModuleStates } from "@/lib/services/curriculum";
import { finalReady, getQuiz } from "@/lib/services/quizzes";

export const metadata: Metadata = { title: "Final assessment" };

export default async function Final({ params }: { params: Promise<{ module: string }> }) {
  const user = await requireUser();
  const { module: slug } = await params;
  const m = (await getModuleStates(user)).find((x) => x.slug === slug);
  if (!m?.final) notFound();
  if (!m.unlocked) return <Locked title={m.title} requires={m.requires} />;
  if (!finalReady(m) && user.role === "student") {
    const missing = m.lessons.find((l) => !l.done)!;
    return <Empty title="Finish the lessons first" action={<LinkButton look="primary" href={`/modules/${m.slug}/${missing.slug}`}>Continue with {missing.title}</LinkButton>}>The final assessment of {m.title} opens when all its lessons are complete.</Empty>;
  }
  const quiz = await getQuiz(user, m.final.id);
  return (
    <div className="max-w-[72ch]">
      <PageHead title={`${m.title}: final assessment`}>{quiz.questions.length} questions. You need {quiz.passPercent}% to pass and have 6 attempts an hour. <Link className="text-signal-text underline underline-offset-4" href={`/modules/${m.slug}`}>Back to the module</Link></PageHead>
      {m.final.passed ? <Notice tone="good" className="mb-8">You have passed this assessment. Best score: {m.final.best}%. You can take it again for practice.</Notice> : null}
      <Quiz quiz={quiz} onPassLabel={<LinkButton look="primary" href={`/modules/${m.slug}`}>Back to the module</LinkButton>} />
    </div>
  );
}
