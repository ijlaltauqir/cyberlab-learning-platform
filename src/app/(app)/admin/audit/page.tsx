import type { Metadata } from "next";
import { dateTime, Empty, PageHead } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { listAudit } from "@/lib/services/admin";

export const metadata: Metadata = { title: "Audit log" };

export default async function Audit() {
  await requirePermission("audit:read");
  const rows = await listAudit();
  return (
    <>
      <PageHead title="Audit log">The last 100 administrative actions. The application can add entries but has no function to change or delete them.</PageHead>
      {rows.length ? <div className="overflow-x-auto"><table className="data-table min-w-[48rem]"><thead><tr><th scope="col">Time</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Detail</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{dateTime(r.createdAt)}</td><td>{r.actor ?? r.actorId}<br /><span className="text-muted">{r.actorRole}</span></td><td className="font-mono text-sm">{r.action}</td><td className="break-all font-mono text-sm">{r.target}</td><td className="break-words text-sm text-soft">{Object.entries(r.detail).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") || "nothing" : String(v)}`).join("; ")}</td></tr>)}</tbody></table></div> : <Empty title="No administrative actions yet" />}
    </>
  );
}
