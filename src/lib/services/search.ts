import { and, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { commandReference } from "@content/commands";
import { escapeLike } from "./admin";
import { getModuleStates, type Viewer } from "./curriculum";
import { listLabs } from "./labs";

export type SearchHit = { type: "module" | "lesson" | "lab" | "command"; title: string; detail: string; href: string; locked: boolean };

export async function search(viewer: Viewer, raw: string): Promise<SearchHit[]> {
  const term = raw.trim();
  if (term.length < 2) return [];
  const like = `%${escapeLike(term)}%`;
  const needle = term.toLowerCase();
  const [states, labs, lessons] = await Promise.all([
    getModuleStates(viewer), listLabs(viewer),
    db.select({ id: schema.lesson.id, inTitle: ilike(schema.lesson.title, like) }).from(schema.lesson).where(and(eq(schema.lesson.published, true), or(ilike(schema.lesson.title, like), ilike(schema.lesson.body, like)))).limit(60),
  ]);
  const matches = new Map(lessons.map((l) => [l.id, Boolean(l.inTitle)]));
  const hits: (SearchHit & { rank: number })[] = [];
  for (const m of states) {
    if (`${m.title} ${m.summary}`.toLowerCase().includes(needle)) hits.push({ type: "module", title: m.title, detail: m.summary, href: `/modules/${m.slug}`, locked: !m.unlocked, rank: 0 });
    for (const l of m.lessons) if (matches.has(l.id)) hits.push({ type: "lesson", title: l.title, detail: m.title, href: `/modules/${m.slug}/${l.slug}`, locked: !m.unlocked, rank: matches.get(l.id) ? 1 : 3 });
  }
  for (const l of labs) if (`${l.title} ${l.summary} ${l.category}`.toLowerCase().includes(needle)) hits.push({ type: "lab", title: l.title, detail: l.summary, href: `/labs/${l.slug}`, locked: !l.unlocked, rank: 2 });
  for (const c of commandReference) if (c.name === needle || `${c.name} ${c.summary}`.toLowerCase().includes(needle)) hits.push({ type: "command", title: c.name, detail: c.summary, href: `/terminal?q=${encodeURIComponent(c.name)}`, locked: false, rank: c.name === needle ? 0 : 4 });
  return hits.sort((a, b) => a.rank - b.rank).slice(0, 40).map(({ type, title, detail, href, locked }) => ({ type, title, detail, href, locked }));
}
