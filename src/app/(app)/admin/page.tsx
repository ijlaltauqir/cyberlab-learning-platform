import type { Metadata } from "next";
import { Stat } from "@/components/learn/pieces";
import { dateTime, PageHead, Panel } from "@/components/ui";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getOverview, listErrors } from "@/lib/services/admin";

export const metadata: Metadata = { title: "Platform activity" };

export default async function AdminHome() {
  const user = await requirePermission("activity:read");
  const [o, errors] = await Promise.all([getOverview(), can(user.role, "audit:read") ? listErrors() : []]);
  return (
    <div className="space-y-10">
      <PageHead title="Platform activity">Totals for all learners. Individual records are not shown here.</PageHead>
      <Panel><dl className="grid grid-cols-2 gap-6 sm:grid-cols-5"><Stat label="Accounts" value={o.users} /><Stat label="Active in 7 days" value={o.active} /><Stat label="Modules completed" value={o.completions} /><Stat label="Open reports" value={o.openIssues} /><Stat label="Errors in 24 h" value={o.errors} /></dl></Panel>
      <section aria-labelledby="days"><h2 id="days" className="mb-3 text-xl">Last 14 days</h2>{o.days.length ? <div className="overflow-x-auto"><table className="data-table"><thead><tr><th scope="col">Day (UTC)</th><th scope="col">Learners</th><th scope="col">Lessons finished</th><th scope="col">Lab tasks solved</th></tr></thead><tbody>{o.days.map((d) => <tr key={d.day} className="tabular-nums"><td>{d.day}</td><td>{d.learners}</td><td>{d.lessons}</td><td>{d.tasks}</td></tr>)}</tbody></table></div> : <p className="text-muted">No finished work in this period.</p>}</section>
      <section aria-labelledby="mods"><h2 id="mods" className="mb-3 text-xl">Modules</h2><div className="overflow-x-auto"><table className="data-table min-w-[34rem]"><thead><tr><th scope="col">Module</th><th scope="col">Learners started</th><th scope="col">Completed</th><th scope="col">Average final score</th></tr></thead><tbody>{o.perModule.map((m) => <tr key={m.id} className="tabular-nums"><td>{m.title}</td><td>{m.started}</td><td>{m.completed}</td><td>{m.averageFinal === null ? "None yet" : `${m.averageFinal}%`}</td></tr>)}</tbody></table></div></section>
      {can(user.role, "audit:read") ? <section aria-labelledby="errs"><h2 id="errs" className="mb-3 text-xl">Recent server errors</h2>{errors.length ? <div className="overflow-x-auto"><table className="data-table"><thead><tr><th scope="col">Time</th><th scope="col">Route</th><th scope="col">Message</th></tr></thead><tbody>{errors.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{dateTime(e.createdAt)}</td><td className="font-mono text-sm">{e.route}</td><td className="break-words">{e.message}</td></tr>)}</tbody></table></div> : <p className="text-muted">None recorded.</p>}</section> : null}
    </div>
  );
}
