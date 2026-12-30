import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseEditor } from "@/components/admin/editor";
import { PageHead } from "@/components/ui";
import { editorId } from "@/lib/api/editor-page";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Edit course" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("content:write");
  const id = editorId((await params).id);
  const [row] = id === null ? [] : await db.select().from(schema.course).where(eq(schema.course.id, id));
  if (id !== null && !row) notFound();
  const initial = row ? { slug: row.slug, title: row.title, category: row.category, summary: row.summary, position: row.position, published: row.published } : { slug: "", title: "", category: "", summary: "", position: 100, published: false };
  return <div className="max-w-3xl"><PageHead title={row ? "Edit course" : "Create course"} /><CourseEditor id={id} initial={initial} canDelete={can(user.role, "content:delete")} /></div>;
}
