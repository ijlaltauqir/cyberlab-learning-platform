import { Check, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChoosePath } from "@/components/learn/choose-path";
import { cx, duration, Meter, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getModuleStates, getPaths } from "@/lib/services/curriculum";

export const metadata: Metadata = { title: "Learning paths" };

export default async function Paths() {
  const user = await requireUser();
  const paths = await getPaths(await getModuleStates(user));
  const active = user.activePathSlug ?? paths[0]?.slug;
  return (
    <>
      <PageHead title="Learning paths">A path is a route through the modules towards one kind of work. Modules shared between paths count for all of them, so you can switch at any time.</PageHead>
      <ul className="grid gap-6 xl:grid-cols-2">
        {paths.map((p) => (
          <li key={p.id} className={cx("flex flex-col rounded-panel border bg-panel p-6", p.slug === active ? "border-accent/70" : "border-line")}>
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl">{p.title}</h2><p className="mt-1 text-muted">{p.audience}</p></div><ChoosePath slug={p.slug} active={p.slug === active} /></div>
            <p className="mt-3 text-soft">{p.summary}</p>
            <Meter value={p.percent} label={`${p.title} progress`} className="mt-5" />
            <p className="mt-2 text-sm text-muted">{p.percent}% complete, {p.modules.length} modules, about {duration(p.minutes)}</p>
            <ol className="mt-5 space-y-1">
              {p.modules.map((m, i) => <li key={m.slug}><Link href={`/modules/${m.slug}`} className="flex min-h-9 items-center gap-3 rounded-control px-2 hover:bg-card"><span className="w-5 text-right text-sm tabular-nums text-muted">{i + 1}</span><span className={m.unlocked ? "" : "text-muted"}>{m.title}</span>{m.completed ? <Check aria-label="Completed" className="ml-auto size-4 text-accent" strokeWidth={3} /> : !m.unlocked ? <Lock aria-label="Locked" className="ml-auto size-3.5 text-muted" /> : m.percent ? <span className="ml-auto text-sm tabular-nums text-muted">{m.percent}%</span> : null}</Link></li>)}
            </ol>
          </li>
        ))}
      </ul>
    </>
  );
}
