import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ModuleRow } from "@/components/learn/pieces";
import { Button, Empty, LinkButton, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getModuleStates } from "@/lib/services/curriculum";

export const metadata: Metadata = { title: "Courses" };

const filters = z.object({
  category: z.string().max(60).catch(""), level: z.enum(["", "beginner", "intermediate", "advanced", "expert"]).catch(""), status: z.enum(["", "open", "started", "completed", "locked"]).catch(""),
});

export default async function Courses({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const { category, level, status } = filters.parse(await searchParams);
  const all = await getModuleStates(user);
  const categories = [...new Set(all.map((m) => m.course.category))];
  const shown = all.filter((m) => (!category || m.course.category === category) && (!level || m.level === level) &&
    (!status || (status === "completed" ? m.completed : status === "locked" ? !m.unlocked : status === "started" ? m.percent > 0 && !m.completed : m.unlocked && !m.completed)));
  const courses = [...new Map(shown.map((m) => [m.course.slug, m.course])).values()];
  const select = (name: string, label: string, value: string, options: [string, string][]) => (
    <div className="min-w-40 flex-1 sm:flex-none"><label htmlFor={name} className="mb-1.5 block text-sm font-semibold">{label}</label><select id={name} name={name} defaultValue={value} className="field"><option value="">Any</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
  );
  return (
    <>
      <PageHead title="Courses">Each course groups related modules. A module has lessons, at least one lab and a final assessment.</PageHead>
      <form className="mb-8 flex flex-wrap items-end gap-3">
        {select("category", "Category", category, categories.map((c) => [c, c]))}
        {select("level", "Level", level, [["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"], ["expert", "Expert"]])}
        {select("status", "Status", status, [["open", "Open"], ["started", "In progress"], ["completed", "Completed"], ["locked", "Locked"]])}
        <Button type="submit">Filter</Button>
        {category || level || status ? <Link href="/courses" className="px-2 py-2 text-signal-text underline underline-offset-4">Clear filters</Link> : null}
      </form>
      {courses.length ? <div className="space-y-12">{courses.map((c) => <section key={c.slug} aria-labelledby={`c-${c.slug}`}><h2 id={`c-${c.slug}`} className="border-b border-edge pb-3 text-2xl">{c.title}</h2><ul>{shown.filter((m) => m.course.slug === c.slug).map((m) => <ModuleRow key={m.slug} m={m} />)}</ul></section>)}</div>
        : <Empty title="No module matches these filters" action={<LinkButton href="/courses">Show all courses</LinkButton>}>Try a different level or status.</Empty>}
    </>
  );
}
