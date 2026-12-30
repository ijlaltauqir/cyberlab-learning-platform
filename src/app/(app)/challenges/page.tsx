import { Check, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cx, duration, LevelTag, Meter, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { listLabs } from "@/lib/services/labs";

export const metadata: Metadata = { title: "Labs and challenges" };

export default async function Challenges() {
  const user = await requireUser();
  const all = await listLabs(user);
  const list = (labs: typeof all) => (
    <ul>
      {labs.map((l) => (
        <li key={l.slug} className="border-t border-line first:border-t-0">
          <Link href={`/labs/${l.slug}`} className="group grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <div><h3 className={cx("flex items-center gap-2 text-lg group-hover:text-accent", !l.unlocked && "text-soft")}>{l.title}{l.completed ? <Check aria-label="Completed" className="size-4 text-accent" strokeWidth={3} /> : !l.unlocked ? <Lock aria-label="Locked" className="size-3.5 text-muted" /> : null}</h3><p className="mt-1 max-w-2xl text-soft">{l.summary}</p>{!l.unlocked && l.challenge ? <p className="mt-1 text-sm text-muted">Opens after {l.gate}</p> : null}</div>
            <div className="space-y-1.5 text-sm text-muted sm:text-right"><LevelTag level={l.level} /><p>{l.category}, {duration(l.minutes)}</p>{l.solved > 0 && !l.completed ? <Meter value={(l.solved / l.tasks) * 100} label={`${l.title} progress`} /> : null}</div>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <PageHead title="Labs and challenges">Everything here runs in a simulator and is checked on the server.</PageHead>
      <section aria-labelledby="ch-title"><h2 id="ch-title" className="border-b border-edge pb-3 text-2xl">Challenges</h2><p className="mt-3 max-w-2xl text-muted">Optional cases with less guidance. They do not count towards a module, but some achievements need them.</p>{list(all.filter((l) => l.challenge))}</section>
      <section aria-labelledby="labs-title" className="mt-14"><h2 id="labs-title" className="border-b border-edge pb-3 text-2xl">Module labs</h2>{list(all.filter((l) => !l.challenge))}</section>
    </>
  );
}
