import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonEditor, type LessonDraft } from "@/components/admin/editor";
import { Empty, LinkButton, PageHead } from "@/components/ui";
import { editorId, queryId } from "@/lib/api/editor-page";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Edit lesson" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ module?: string }> }) {
  const user = await requirePermission("content:write");
  const s = schema;
  const id = editorId((await params).id);
  const modules = await db.select({ id: s.module.id, title: s.module.title }).from(s.module).orderBy(asc(s.module.position));
  if (!modules.length) return <Empty title="Create a module first" action={<LinkButton look="primary" href="/admin/content/modules/new">Add module</LinkButton>}>Every lesson belongs to a module.</Empty>;
  const [row] = id === null ? [] : await db.select().from(s.lesson).where(eq(s.lesson.id, id));
  if (id !== null && !row) notFound();
  const initial: LessonDraft = row
    ? { moduleId: row.moduleId, slug: row.slug, title: row.title, objectives: row.objectives, body: row.body, minutes: row.minutes, position: row.position, published: row.published }
    : { moduleId: queryId((await searchParams).module) ?? modules[0]!.id, slug: "", title: "", objectives: [], body: "", minutes: 10, position: 100, published: false };
  return <div className="max-w-4xl"><PageHead title={row ? "Edit lesson" : "Add lesson"} /><LessonEditor id={id} initial={initial} modules={modules} canDelete={can(user.role, "content:delete")} /></div>;
}
