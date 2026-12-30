import type { Metadata } from "next";
import Link from "next/link";
import { ActivityChart, ModuleRow, Stat } from "@/components/learn/pieces";
import { CurriculumMap } from "@/components/map";
import { dateText, duration, LinkButton, Meter, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { achievements, utcDay } from "@/lib/services/achievements";
import { getModuleStates, getPaths, nextStep } from "@/lib/services/curriculum";
import { listLabs } from "@/lib/services/labs";
import { getActivity, getEarned, getStats } from "@/lib/services/progress";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireUser();
  const states = await getModuleStates(user);
  const [paths, stats, activity, earned, labs] = await Promise.all([getPaths(states), getStats(user.id, states), getActivity(user.id), getEarned(user.id), listLabs(user)]);
  const path = paths.find((p) => p.slug === user.activePathSlug) ?? paths[0];
  const next = (path && nextStep(path.modules)) ?? nextStep(states);
  const today = utcDay();
  const minutesToday = activity.find((a) => a.day === today)?.minutes ?? 0;
  const overall = states.length ? Math.round(states.reduce((n, m) => n + m.percent, 0) / states.length) : 0;
  const isNew = stats.lessons + stats.labs + stats.challenges === 0;
  const recommended = [...(path?.modules ?? []), ...states].filter((m, i, all) => m.unlocked && !m.completed && all.indexOf(m) === i).slice(0, 3);
  const challenges = labs.filter((l) => l.challenge);

  return (
    <div className="space-y-10">
      <section aria-labelledby="hello" className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between rounded-panel border border-accent/50 bg-accent-deep/40 p-6 sm:p-8">
          <div>
            <h1 id="hello" className="text-[1.75rem] sm:text-[2rem]">{isNew ? `Welcome, ${user.name}` : `Welcome back, ${user.name}`}</h1>
            {next ? (
              <><p className="mt-5 text-muted">{isNew ? "Start here" : "Continue learning"}</p><p className="mt-1 font-display text-xl font-bold">{next.title}</p><p className="mt-1 text-soft">{next.kind === "lab" ? "Lab in" : next.kind === "final" ? "Last step of" : "Lesson in"} {next.module}, about {duration(next.minutes)}</p></>
            ) : <p className="mt-4 max-w-lg text-soft">You have finished everything that is open to you. The challenges and the practice terminal are always available.</p>}
          </div>
          <div className="mt-7">{next ? <LinkButton look="primary" href={next.href}>{isNew ? "Start" : "Continue"}</LinkButton> : <LinkButton look="primary" href="/challenges">Browse challenges</LinkButton>}</div>
        </div>
        <Panel aria-labelledby="path-title">
          <h2 id="path-title" className="text-lg">Your path: {path?.title}</h2>
          <Meter value={path?.percent ?? 0} label="Path progress" className="mt-4" />
          <p className="mt-2 text-sm text-muted">{path?.percent ?? 0}% of this path, {overall}% of all modules</p>
          <dl className="mt-6 grid grid-cols-2 gap-5">
            <Stat label="Streak" value={`${stats.currentStreak} day${stats.currentStreak === 1 ? "" : "s"}`} detail={`Longest: ${stats.longestStreak}`} />
            <Stat label="Today" value={`${minutesToday} min`} detail={`Goal: ${user.goalMinutes} min`} />
          </dl>
          <Link href="/paths" className="mt-5 inline-block text-[0.95rem] text-signal-text underline underline-offset-4">Change path</Link>
        </Panel>
      </section>

      <section aria-labelledby="map-title">
        <h2 id="map-title" className="mb-5 text-xl">Your map</h2>
        <CurriculumMap nodes={states.map((m) => ({ slug: m.slug, title: m.title, level: m.level, requires: m.requires.map((r) => r.slug), completed: m.completed, unlocked: m.unlocked, percent: m.percent }))} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel aria-labelledby="activity-title"><h2 id="activity-title" className="mb-5 text-lg">Daily learning activity</h2><ActivityChart days={activity} today={today} /></Panel>
        <Panel aria-labelledby="stats-title">
          <h2 id="stats-title" className="mb-5 text-lg">Learning statistics</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            <Stat label="Modules" value={`${stats.modules} / ${stats.totalModules}`} /><Stat label="Lessons" value={stats.lessons} /><Stat label="Module labs" value={stats.labs} />
            <Stat label="Challenges" value={`${stats.challenges} / ${challenges.length}`} /><Stat label="XP" value={stats.xp} /><Stat label="Study time" value={duration(stats.minutes)} detail="Estimated" />
          </dl>
        </Panel>
      </div>

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section aria-labelledby="rec-title"><h2 id="rec-title" className="text-xl">Recommended modules</h2>{recommended.length ? <ul className="mt-2">{recommended.map((m) => <ModuleRow key={m.slug} m={m} />)}</ul> : <p className="mt-3 text-muted">Every open module is complete.</p>}</section>
        <section aria-labelledby="ach-title">
          <h2 id="ach-title" className="text-xl">Recent achievements</h2>
          {earned.length ? <ul className="mt-4 space-y-3">{earned.slice(0, 4).map((e) => { const a = achievements.find((x) => x.id === e.achievement); return a ? <li key={a.id}><p className="font-semibold">{a.title}</p><p className="text-sm text-muted">{a.description}, {dateText(e.earnedAt)}</p></li> : null; })}</ul> : <p className="mt-3 text-muted">None yet. The first one comes with your first lesson.</p>}
          <h2 className="mt-8 text-xl">Completed challenges</h2>
          {challenges.some((c) => c.completed) ? <ul className="mt-3 space-y-1.5">{challenges.filter((c) => c.completed).map((c) => <li key={c.slug}><Link className="underline underline-offset-4 hover:text-accent" href={`/labs/${c.slug}`}>{c.title}</Link></li>)}</ul> : <p className="mt-3 text-muted">None yet. <Link className="text-signal-text underline underline-offset-4" href="/labs/breadcrumbs">Breadcrumbs</Link> is open to everyone and takes 15 minutes.</p>}
        </section>
      </div>
    </div>
  );
}
