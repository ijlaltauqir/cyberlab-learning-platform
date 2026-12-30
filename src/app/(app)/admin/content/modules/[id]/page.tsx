import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleEditor, type ModuleDraft } from "@/components/admin/editor";
import { Empty, LinkButton, PageHead } from "@/components/ui";
import { editorId, queryId } from "@/lib/api/editor-page";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Edit module" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ course?: string }> }) {
  const user = await requirePermission("content:write");
  const s = schema;
  const id = editorId((await params).id);
  const [courses, modules] = await Promise.all([db.select({ id: s.course.id, title: s.course.title }).from(s.course).orderBy(asc(s.course.position)), db.select({ id: s.module.id, title: s.module.title }).from(s.module).orderBy(asc(s.module.position))]);
  if (!courses.length) return <Empty title="Create a course first" action={<LinkButton look="primary" href="/admin/content/courses/new">Create course</LinkButton>}>Every module belongs to a course.</Empty>;
  const [row] = id === null ? [] : await db.select().from(s.module).where(eq(s.module.id, id));
  if (id !== null && !row) notFound();
  const requires = id === null ? [] : (await db.select({ r: s.modulePrerequisite.requiresId }).from(s.modulePrerequisite).where(eq(s.modulePrerequisite.moduleId, id))).map((x) => x.r);
  const initial: ModuleDraft = row
    ? { courseId: row.courseId, slug: row.slug, title: row.title, summary: row.summary, overview: row.overview, level: row.level, minutes: row.minutes, objectives: row.objectives, position: row.position, published: row.published, requires }
    : { courseId: queryId((await searchParams).course) ?? courses[0]!.id, slug: "", title: "", summary: "", overview: "", level: "beginner", minutes: 60, objectives: [], position: 100, published: false, requires: [] };
  return <div className="max-w-3xl"><PageHead title={row ? "Edit module" : "Add module"} /><ModuleEditor id={id} initial={initial} courses={courses} modules={modules} canDelete={can(user.role, "content:delete")} /></div>;
}
