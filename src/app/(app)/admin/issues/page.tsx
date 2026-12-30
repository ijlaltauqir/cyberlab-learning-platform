import type { Metadata } from "next";
import Link from "next/link";
import { IssueActions } from "@/components/admin/controls";
import { cx, dateTime, Empty, PageHead } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { listIssues } from "@/lib/services/admin";

export const metadata: Metadata = { title: "Problem reports" };

export default async function Issues() {
  const user = await requirePermission("issues:manage");
  const rows = await listIssues(user);
  return (
    <>
      <PageHead title="Problem reports">Sent by learners from lessons and labs. Open reports come first.</PageHead>
      {rows.length ? <ul>{rows.map((r) => <li key={r.id} className="grid gap-x-8 gap-y-3 border-b border-line py-5 lg:grid-cols-[minmax(0,1fr)_auto]"><div><p className="whitespace-pre-wrap break-words">{r.message}</p><p className="mt-2 text-sm text-muted"><Link className="text-signal-text underline underline-offset-4" href={r.location}>{r.location}</Link>, {dateTime(r.createdAt)}{r.reporter ? `, from ${r.reporter}` : ""}, <span className={cx(r.status === "open" && "text-warn")}>{r.status}</span></p></div><IssueActions id={r.id} status={r.status} /></li>)}</ul> : <Empty title="No reports">Learners can report a problem from any lesson or lab.</Empty>}
    </>
  );
}
