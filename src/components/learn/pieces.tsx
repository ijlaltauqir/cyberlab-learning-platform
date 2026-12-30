import { Check, Lock } from "lucide-react";
import Link from "next/link";
import type { ModuleState } from "@/lib/services/curriculum";
import { cx, duration, LevelTag, LinkButton, Meter, Panel } from "@/components/ui";

export function ModuleRow({ m }: { m: ModuleState }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={`/modules/${m.slug}`} className="group grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div className="min-w-0">
          <h3 className={cx("flex items-center gap-2 text-lg group-hover:text-accent", !m.unlocked && "text-soft")}>
            {m.title}
            {m.completed ? <Check aria-label="Completed" className="size-4 text-accent" strokeWidth={3} /> : !m.unlocked ? <Lock aria-label="Locked" className="size-3.5 text-muted" /> : null}
            {!m.published ? <span className="rounded-control border border-warn/60 px-1.5 text-xs font-semibold text-warn">Draft</span> : null}
          </h3>
          <p className="mt-1 max-w-2xl text-soft">{m.summary}</p>
          {!m.unlocked ? <p className="mt-1 text-sm text-muted">Needs {m.requires.filter((r) => !r.completed).map((r) => r.title).join(" and ")}</p> : null}
        </div>
        <div className="space-y-1.5 text-sm text-muted sm:text-right">
          <LevelTag level={m.level} />
          <p>{m.lessons.length} lessons, {m.labs.length} lab{m.labs.length === 1 ? "" : "s"}, {duration(m.minutes)}</p>
          {m.percent > 0 && !m.completed ? <Meter value={m.percent} label={`${m.title} progress`} /> : null}
        </div>
      </Link>
    </li>
  );
}

export function Locked({ title, requires }: { title: string; requires: { slug: string; title: string; completed: boolean }[] }) {
  return (
    <Panel className="max-w-2xl">
      <Lock aria-hidden className="size-6 text-muted" />
      <h1 className="mt-3 text-2xl">{title} is locked</h1>
      <p className="mt-2 text-soft">It builds on work you have not finished yet. Complete these first, including the final assessment:</p>
      <ul className="mt-4 space-y-2">{requires.map((r) => <li key={r.slug} className="flex items-center gap-2">{r.completed ? <Check aria-label="Done" className="size-4 text-accent" strokeWidth={3} /> : <Lock aria-label="Not done" className="size-4 text-muted" />}<Link className="underline underline-offset-4 hover:text-accent" href={`/modules/${r.slug}`}>{r.title}</Link></li>)}</ul>
      <LinkButton look="primary" className="mt-6" href={`/modules/${requires.find((r) => !r.completed)?.slug ?? ""}`}>Open the first one</LinkButton>
    </Panel>
  );
}

export function Stat({ value, label, detail }: { value: string | number; label: string; detail?: string }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd className="mt-0.5 font-display text-2xl font-bold tabular-nums">{value}</dd>{detail ? <dd className="text-sm text-muted">{detail}</dd> : null}</div>;
}

/** Two weeks of finished work. Column height is lessons plus lab tasks. */
export function ActivityChart({ days, today }: { days: { day: string; lessons: number; tasks: number; quizzes: number; minutes: number }[]; today: string }) {
  const start = Date.parse(today);
  const series = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(start - (13 - i) * 86_400_000).toISOString().slice(0, 10);
    const d = days.find((x) => x.day === day);
    return { day, lessons: d?.lessons ?? 0, tasks: d?.tasks ?? 0 };
  });
  const peak = Math.max(4, ...series.map((s) => s.lessons + s.tasks));
  const label = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(d));
  return (
    <figure>
      <div role="img" aria-label={`Last 14 days: ${series.reduce((n, s) => n + s.lessons, 0)} lessons and ${series.reduce((n, s) => n + s.tasks, 0)} lab tasks finished`} className="flex h-32 items-end gap-1.5 border-b border-edge">
        {series.map((s) => (
          <div key={s.day} title={`${s.day}: ${s.lessons} lessons, ${s.tasks} lab tasks`} className="flex h-full flex-1 flex-col justify-end gap-[2px]">
            {s.tasks ? <div className="rounded-t-[2px] bg-signal" style={{ height: `${(s.tasks / peak) * 100}%` }} /> : null}
            {s.lessons ? <div className={cx("bg-accent", !s.tasks && "rounded-t-[2px]")} style={{ height: `${(s.lessons / peak) * 100}%` }} /> : null}
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1 flex gap-1.5 text-xs text-muted">{series.map((s, i) => <span key={s.day} className="flex-1 text-center">{i % 2 ? label(s.day) : ""}</span>)}</div>
      <figcaption className="mt-3 flex gap-5 text-sm text-muted"><span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[2px] bg-accent" />Lessons</span><span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[2px] bg-signal" />Lab tasks</span></figcaption>
    </figure>
  );
}
