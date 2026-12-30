import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { LinkButton, PageHead } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { listCourses } from "@/lib/services/admin";

export const metadata: Metadata = { title: "Content" };
const link = "hover:text-accent hover:underline underline-offset-4";
const Draft = () => <span className="ml-2 rounded-control border border-warn/60 px-1.5 text-xs font-semibold text-warn">Draft</span>;

export default async function Content() {
  await requirePermission("content:write");
  const s = schema;
  const [courses, modules, lessons, quizzes] = await Promise.all([
    listCourses(), db.select().from(s.module).orderBy(asc(s.module.position), asc(s.module.id)),
    db.select({ id: s.lesson.id, moduleId: s.lesson.moduleId, title: s.lesson.title, published: s.lesson.published }).from(s.lesson).orderBy(asc(s.lesson.position), asc(s.lesson.id)),
    db.select({ id: s.quiz.id, moduleId: s.quiz.moduleId, lessonId: s.quiz.lessonId, kind: s.quiz.kind }).from(s.quiz),
  ]);
  return (
    <>
      <PageHead title="Content" action={<LinkButton look="primary" href="/admin/content/courses/new">Create course</LinkButton>}>Courses contain modules, and modules contain lessons and a final assessment. Labs are part of the source code, because their checks are programs.</PageHead>
      <div className="space-y-12">
        {courses.map((c) => (
          <section key={c.id} aria-labelledby={`c${c.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-3"><h2 id={`c${c.id}`} className="text-xl"><Link className={link} href={`/admin/content/courses/${c.id}`}>{c.title}</Link>{c.published ? null : <Draft />}</h2><LinkButton href={`/admin/content/modules/new?course=${c.id}`}>Add module</LinkButton></div>
            {modules.filter((m) => m.courseId === c.id).map((m) => {
              const final = quizzes.find((q) => q.moduleId === m.id && q.kind === "final");
              return (
                <details key={m.id} className="border-b border-line">
                  <summary className="py-3.5 font-semibold">{m.title}{m.published ? null : <Draft />}</summary>
                  <div className="pb-5 pl-5">
                    <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem]"><Link className="text-signal-text underline underline-offset-4" href={`/admin/content/modules/${m.id}`}>Edit module</Link><Link className="text-signal-text underline underline-offset-4" href={`/admin/content/lessons/new?module=${m.id}`}>Add lesson</Link><Link className="text-signal-text underline underline-offset-4" href={final ? `/admin/content/quizzes/${final.id}` : `/admin/content/quizzes/new?module=${m.id}`}>{final ? "Edit final assessment" : "Create final assessment"}</Link></p>
                    <ol className="mt-3">{lessons.filter((l) => l.moduleId === m.id).map((l) => { const check = quizzes.find((q) => q.lessonId === l.id); return <li key={l.id} className="flex flex-wrap justify-between gap-x-6 border-t border-line py-2.5"><Link className={link} href={`/admin/content/lessons/${l.id}`}>{l.title}{l.published ? null : <Draft />}</Link><Link className="text-[0.95rem] text-muted hover:text-ink" href={check ? `/admin/content/quizzes/${check.id}` : `/admin/content/quizzes/new?module=${m.id}&lesson=${l.id}`}>{check ? "Edit knowledge check" : "Create knowledge check"}</Link></li>; })}</ol>
                  </div>
                </details>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
