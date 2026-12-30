import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivityChart, Stat } from "@/components/learn/pieces";
import { dateTime, duration, Empty, LinkButton, Meter, PageHead, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { utcDay } from "@/lib/services/achievements";
import { getModuleStates } from "@/lib/services/curriculum";
import { getActivity, getStats, getXpEvents } from "@/lib/services/progress";

export const metadata: Metadata = { title: "Progress" };

export default async function Progress() {
  const user = await requireUser();
  const s = schema;
  const states = await getModuleStates(user);
  const [stats, activity, events, attempts, recent] = await Promise.all([
    getStats(user.id, states), getActivity(user.id), getXpEvents(user.id, 25),
    db.select({ id: s.quizAttempt.id, title: s.quiz.title, score: s.quizAttempt.scorePercent, passed: s.quizAttempt.passed, at: s.quizAttempt.createdAt }).from(s.quizAttempt).innerJoin(s.quiz, eq(s.quiz.id, s.quizAttempt.quizId)).where(and(eq(s.quizAttempt.userId, user.id), eq(s.quiz.kind, "final"))).orderBy(desc(s.quizAttempt.createdAt)).limit(12),
    db.select({ title: s.lesson.title, slug: s.lesson.slug, module: s.module.slug, at: s.lessonProgress.lastViewedAt }).from(s.lessonProgress).innerJoin(s.lesson, eq(s.lesson.id, s.lessonProgress.lessonId)).innerJoin(s.module, eq(s.module.id, s.lesson.moduleId)).where(and(eq(s.lessonProgress.userId, user.id), isNotNull(s.lessonProgress.lastViewedAt))).orderBy(desc(s.lessonProgress.lastViewedAt)).limit(10),
  ]);
  if (!recent.length && !events.length) return <><PageHead title="Progress" /><Empty title="Nothing to show yet" action={<LinkButton look="primary" href="/dashboard">Start learning</LinkButton>}>Your statistics and history appear here after your first lesson or lab.</Empty></>;
  return (
    <div className="space-y-10">
      <PageHead title="Progress">Study time is estimated from the lessons and labs you finished. Days begin at midnight UTC.</PageHead>
      <Panel><dl className="grid grid-cols-2 gap-6 sm:grid-cols-4"><Stat label="Study time" value={duration(stats.minutes)} detail="Estimated" /><Stat label="Active days" value={stats.activeDays} /><Stat label="Current streak" value={stats.currentStreak} detail={`Longest: ${stats.longestStreak}`} /><Stat label="XP" value={stats.xp} /><Stat label="Lessons" value={stats.lessons} /><Stat label="Lab tasks" value={stats.tasks} /><Stat label="Labs without hints" value={stats.cleanLabs} /><Stat label="Modules" value={`${stats.modules} / ${stats.totalModules}`} /></dl></Panel>
      <section aria-labelledby="act"><h2 id="act" className="mb-5 text-xl">Last 14 days</h2><ActivityChart days={activity} today={utcDay()} /></section>
      <section aria-labelledby="mods"><h2 id="mods" className="mb-3 text-xl">Modules</h2><div className="overflow-x-auto"><table className="data-table min-w-[36rem]"><thead><tr><th scope="col">Module</th><th scope="col">Lessons</th><th scope="col">Labs</th><th scope="col">Best final</th><th scope="col" className="w-48">Progress</th></tr></thead><tbody>{states.map((m) => <tr key={m.id}><td><Link className="hover:text-accent" href={`/modules/${m.slug}`}>{m.title}</Link></td><td className="tabular-nums">{m.lessons.filter((l) => l.done).length} / {m.lessons.length}</td><td className="tabular-nums">{m.labs.filter((l) => l.done).length} / {m.labs.length}</td><td className="tabular-nums">{m.final?.best == null ? "None" : `${m.final.best}%`}</td><td><span className="flex items-center gap-3"><Meter className="flex-1" value={m.percent} label={`${m.title} progress`} /><span className="w-9 text-right text-sm tabular-nums text-muted">{m.percent}%</span></span></td></tr>)}</tbody></table></div></section>
      <div className="grid gap-10 lg:grid-cols-3">
        <section aria-labelledby="hist"><h2 id="hist" className="mb-3 text-xl">Learning history</h2><ul>{recent.map((r) => <li key={`${r.module}/${r.slug}`} className="border-b border-line py-2.5"><Link className="hover:text-accent" href={`/modules/${r.module}/${r.slug}`}>{r.title}</Link><p className="text-sm text-muted">Opened {dateTime(r.at)}</p></li>)}</ul></section>
        <section aria-labelledby="fin"><h2 id="fin" className="mb-3 text-xl">Final assessments</h2>{attempts.length ? <ul>{attempts.map((a) => <li key={a.id} className="border-b border-line py-2.5">{a.title.replace(": final assessment", "")}<p className="text-sm text-muted"><span className={a.passed ? "text-accent" : "text-warn"}>{a.score}%, {a.passed ? "passed" : "not passed"}</span>, {dateTime(a.at)}</p></li>)}</ul> : <p className="text-muted">No attempts yet.</p>}</section>
        <section aria-labelledby="xp"><h2 id="xp" className="mb-3 text-xl">Finished work</h2>{events.length ? <ul>{events.slice(0, 12).map((e) => <li key={e.id} className="flex justify-between gap-4 border-b border-line py-2.5"><span>{e.label}<span className="block text-sm text-muted">{dateTime(e.createdAt)}</span></span><span className="whitespace-nowrap tabular-nums text-muted">{e.amount} XP</span></li>)}</ul> : <p className="text-muted">Nothing finished yet.</p>}</section>
      </div>
    </div>
  );
}
