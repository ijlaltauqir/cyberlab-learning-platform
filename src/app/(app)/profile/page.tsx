import type { Metadata } from "next";
import Link from "next/link";
import { Stat } from "@/components/learn/pieces";
import { dateText, duration, LinkButton, PageHead, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { achievements } from "@/lib/services/achievements";
import { getModuleStates } from "@/lib/services/curriculum";
import { getEarned, getStats } from "@/lib/services/progress";

export const metadata: Metadata = { title: "Profile" };
const ROLE = { student: "Student", instructor: "Instructor", admin: "Administrator" };

export default async function Profile() {
  const user = await requireUser();
  const states = await getModuleStates(user);
  const [stats, earned] = await Promise.all([getStats(user.id, states), getEarned(user.id)]);
  const done = states.filter((m) => m.completed);
  return (
    <div className="space-y-10">
      <PageHead title={user.name} action={<LinkButton href="/settings">Edit in settings</LinkButton>}>{ROLE[user.role]}, member since {dateText(user.createdAt)}. Only you can see this page.</PageHead>
      <Panel><dl className="grid grid-cols-2 gap-6 sm:grid-cols-4"><Stat label="XP" value={stats.xp} /><Stat label="Modules" value={`${stats.modules} / ${stats.totalModules}`} /><Stat label="Labs and challenges" value={stats.labs + stats.challenges} /><Stat label="Study time" value={duration(stats.minutes)} detail="Estimated" /></dl></Panel>
      <section aria-labelledby="certs"><h2 id="certs" className="mb-3 text-xl">Certificates</h2>{done.length ? <ul>{done.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3"><span>{m.title}<span className="block text-sm text-muted">{dateText(m.completedAt!)}</span></span><Link className="text-signal-text underline underline-offset-4" href={`/certificate/${m.certificate}`}>View certificate</Link></li>)}</ul> : <p className="text-muted">Complete a module to receive its certificate. Anyone with the link can view it.</p>}</section>
      <section aria-labelledby="achs"><h2 id="achs" className="mb-3 text-xl">Achievements</h2>{earned.length ? <p className="text-soft">{earned.map((e) => achievements.find((a) => a.id === e.achievement)?.title).filter(Boolean).join(", ")}</p> : <p className="text-muted">None yet.</p>}</section>
    </div>
  );
}
