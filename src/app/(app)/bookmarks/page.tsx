import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { dateText, Empty, LinkButton, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Bookmarks" };

export default async function Bookmarks() {
  const user = await requireUser();
  const s = schema;
  const rows = await db.select({ id: s.lesson.id, title: s.lesson.title, slug: s.lesson.slug, module: s.module.title, moduleSlug: s.module.slug, at: s.bookmark.createdAt }).from(s.bookmark).innerJoin(s.lesson, eq(s.lesson.id, s.bookmark.lessonId)).innerJoin(s.module, eq(s.module.id, s.lesson.moduleId)).where(eq(s.bookmark.userId, user.id)).orderBy(desc(s.bookmark.createdAt));
  return (
    <>
      <PageHead title="Bookmarks" />
      {rows.length ? <ul>{rows.map((r) => <li key={r.id} className="border-b border-line py-4"><Link className="font-semibold hover:text-accent" href={`/modules/${r.moduleSlug}/${r.slug}`}>{r.title}</Link><p className="text-sm text-muted">{r.module}, saved {dateText(r.at)}</p></li>)}</ul> : <Empty title="No bookmarks yet" action={<LinkButton href="/courses">Browse courses</LinkButton>}>Use the bookmark button at the top of a lesson to keep it here.</Empty>}
    </>
  );
}
