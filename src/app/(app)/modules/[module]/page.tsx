import { Check, FlaskConical, GraduationCap, Text } from "lucide-react";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Locked } from "@/components/learn/pieces";
import { Markdown } from "@/components/markdown";
import { cx, dateText, duration, LevelTag, LinkButton, Meter, Notice } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { getModuleStates, nextStep } from "@/lib/services/curriculum";
import { reconcile } from "@/lib/services/progress";
import { finalReady } from "@/lib/services/quizzes";

type Props = { params: Promise<{ module: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [m] = await db.select({ title: schema.module.title }).from(schema.module).where(eq(schema.module.slug, (await params).module));
  return { title: m?.title ?? "Module" };
}

function Row({ href, done, icon, title, meta, disabled }: { href: string; done: boolean; icon: ReactNode; title: string; meta: string; disabled?: string }) {
  const inner = <><span aria-hidden className={cx("flex size-8 shrink-0 items-center justify-center rounded-full border", done ? "border-accent bg-accent text-ground" : "border-edge text-muted")}>{done ? <Check className="size-4" strokeWidth={3} /> : icon}</span><span className="min-w-0 flex-1"><span className="block font-semibold">{title}{done ? <span className="sr-only"> (done)</span> : null}</span><span className="block text-sm text-muted">{disabled ?? meta}</span></span></>;
  return <li className="border-t border-line first:border-t-0">{disabled ? <div className="flex items-center gap-4 py-3.5 opacity-70">{inner}</div> : <Link href={href} className="flex items-center gap-4 py-3.5 hover:text-accent">{inner}</Link>}</li>;
}

export default async function ModulePage({ params }: Props) {
  const user = await requireUser();
  const { module: slug } = await params;
  let m = (await getModuleStates(user)).find((x) => x.slug === slug);
  if (!m) notFound();
  if (!m.unlocked) return <Locked title={m.title} requires={m.requires} />;
  if (await reconcile(user, m)) m = (await getModuleStates(user)).find((x) => x.slug === slug)!;
  const [detail] = await db.select({ overview: schema.module.overview, objectives: schema.module.objectives }).from(schema.module).where(eq(schema.module.id, m.id));
  const next = nextStep([m]);
  const ready = finalReady(m) || user.role !== "student";

  return (
    <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <p className="text-muted"><Link href="/courses" className="hover:text-ink">{m.course.title}</Link></p>
        <h1 className="mt-1 text-[2rem] sm:text-[2.5rem]">{m.title}</h1>
        <p className="mt-3 max-w-2xl text-lg text-soft">{m.summary}</p>
        <div className="mt-6 flex flex-wrap gap-3">{next ? <LinkButton look="primary" href={next.href}>{m.percent ? "Continue" : "Start"}: {next.title}</LinkButton> : null}{m.certificate ? <LinkButton look={next ? "secondary" : "primary"} href={`/certificate/${m.certificate}`}>View certificate</LinkButton> : null}</div>
        {m.completed ? <Notice tone="good" className="mt-6">Completed on {dateText(m.completedAt!)}.</Notice> : null}

        <h2 className="mt-12 text-xl">Lessons</h2>
        <ol className="mt-2">{m.lessons.map((l) => <Row key={l.id} href={`/modules/${m.slug}/${l.slug}`} done={l.done} icon={<Text className="size-4" />} title={l.title} meta={`${l.minutes} min, with a knowledge check`} />)}</ol>
        <h2 className="mt-9 text-xl">Practice in simulated labs</h2>
        {m.labs.length ? <ol className="mt-2">{m.labs.map((l) => <Row key={l.slug} href={`/labs/${l.slug}`} done={l.done} icon={<FlaskConical className="size-4" />} title={l.title} meta={`${l.category}, ${l.minutes} min`} />)}</ol> : <p className="mt-2 text-muted">This module has no lab yet.</p>}
        {m.final ? <><h2 className="mt-9 text-xl">Assessment</h2><ol className="mt-2"><Row href={`/modules/${m.slug}/final`} done={m.final.passed} icon={<GraduationCap className="size-4" />} title="Final assessment" meta={m.final.best === null ? "About 15 min, 75% to pass" : `Best score ${m.final.best}%`} disabled={ready ? undefined : "Opens when all lessons are complete"} /></ol></> : null}
      </div>
      <aside className="space-y-8 lg:border-l lg:border-line lg:pl-10">
        <div><Meter value={m.percent} label="Module progress" /><p className="mt-2 text-sm text-muted">{m.percent}% complete</p></div>
        <dl className="space-y-4">
          <div><dt className="text-sm text-muted">Difficulty</dt><dd className="mt-0.5"><LevelTag level={m.level} /></dd></div>
          <div><dt className="text-sm text-muted">Estimated time</dt><dd className="mt-0.5">{duration(m.minutes)}</dd></div>
          <div><dt className="text-sm text-muted">Prerequisites</dt><dd className="mt-0.5">{m.requires.length ? <ul className="space-y-1">{m.requires.map((r) => <li key={r.slug}><Link className="underline underline-offset-4 hover:text-accent" href={`/modules/${r.slug}`}>{r.title}</Link></li>)}</ul> : "None"}</dd></div>
        </dl>
        <div><h2 className="text-base">You will learn to</h2><ul className="mt-2 list-disc space-y-1.5 pl-5 text-[0.95rem] text-soft">{detail!.objectives.map((o) => <li key={o}>{o}</li>)}</ul></div>
        <div><h2 className="mb-2 text-base">About this module</h2><Markdown tight>{detail!.overview}</Markdown></div>
      </aside>
    </div>
  );
}
