import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { dateText, LevelTag } from "@/components/ui";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Certificate of completion", robots: { index: false } };

/** Public by design, for anyone who has the unguessable code. Shows a name, a module and a date. */
export default async function Certificate({ params }: { params: Promise<{ code: string }> }) {
  const code = z.uuid().safeParse((await params).code);
  if (!code.success) notFound();
  const s = schema;
  const [row] = await db.select({ name: s.user.name, title: s.module.title, level: s.module.level, objectives: s.module.objectives, completedAt: s.moduleCompletion.completedAt }).from(s.moduleCompletion).innerJoin(s.user, eq(s.user.id, s.moduleCompletion.userId)).innerJoin(s.module, eq(s.module.id, s.moduleCompletion.moduleId)).where(eq(s.moduleCompletion.certificateCode, code.data));
  if (!row) notFound();
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <article className="rounded-panel border border-accent/60 bg-panel p-7 sm:p-12">
        <h1 className="text-lg font-semibold text-muted">Certificate of completion</h1>
        <p className="mt-8 font-display text-4xl font-extrabold leading-tight">{row.name}</p>
        <p className="mt-3 text-lg text-soft">completed the module <strong className="text-ink">{row.title}</strong> on {dateText(row.completedAt)}.</p>
        <div className="mt-3"><LevelTag level={row.level} /></div>
        <h2 className="mt-9 text-base">Learning objectives covered</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-soft">{row.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
        <p className="mt-10 border-t border-line pt-5 text-sm text-muted">This confirms that all lessons, simulated labs and the final assessment of the module were completed on CyberLab. It is not an accredited qualification. Code: <span className="break-all font-mono">{code.data}</span></p>
      </article>
    </div>
  );
}
