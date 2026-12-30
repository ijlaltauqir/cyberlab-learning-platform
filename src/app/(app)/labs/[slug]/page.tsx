import type { Metadata } from "next";
import Link from "next/link";
import { findLab } from "@content/labs";
import { LabClient } from "@/components/lab/lab-client";
import { ReportIssue } from "@/components/learn/actions";
import { Locked } from "@/components/learn/pieces";
import { Markdown } from "@/components/markdown";
import { duration, LevelTag } from "@/components/ui";
import { orLocked } from "@/lib/api/page";
import { requireUser } from "@/lib/auth/session";
import { getModuleStates } from "@/lib/services/curriculum";
import { getLabView } from "@/lib/services/labs";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findLab((await params).slug)?.title ?? "Lab" };
}

export default async function LabPage({ params }: Props) {
  const user = await requireUser();
  const { slug } = await params;
  const view = await orLocked(getLabView(user, slug));
  if (!view) {
    const lab = findLab(slug)!;
    const gate = (await getModuleStates(user)).find((m) => m.slug === (lab.module ?? lab.after));
    const requires = !gate ? [] : lab.module ? gate.requires : [{ slug: gate.slug, title: gate.title, completed: gate.completed }];
    return <Locked title={lab.title} requires={requires} />;
  }
  const { lab } = view;
  const back = lab.module ? { href: `/modules/${lab.module}`, label: "Back to the module" } : { href: "/challenges", label: "More challenges" };
  return (
    <LabClient key={lab.slug} view={view} back={back} brief={
      <>
        <p className="text-muted"><Link href={back.href} className="hover:text-ink">{view.moduleTitle ?? "Challenges"}</Link></p>
        <h1 className="mt-1 text-[1.9rem] sm:text-[2.2rem]">{lab.title}</h1>
        <div className="mb-5 mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted"><LevelTag level={lab.level} /><span>{lab.category}</span><span>{duration(lab.minutes)}</span><ReportIssue /></div>
        <Markdown tight>{lab.brief}</Markdown>
      </>
    } />
  );
}
