import type { Metadata } from "next";
import { RoleSelect } from "@/components/admin/controls";
import { Button, dateText, Empty, LinkButton, PageHead } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { listUsers } from "@/lib/services/admin";
import { pageQuery } from "@/lib/validation";

export const metadata: Metadata = { title: "Users" };

export default async function Users({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("users:read");
  const parsed = pageQuery.safeParse(await searchParams);
  const { q, page } = parsed.success ? parsed.data : { q: "", page: 1 };
  const { rows, total, pageSize } = await listUsers(q, page);
  const url = (p: number) => `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <>
      <PageHead title="Users">{total} account{total === 1 ? "" : "s"}{q ? ` matching "${q}"` : ""}</PageHead>
      <form className="mb-6 flex max-w-lg items-end gap-2"><div className="flex-1"><label htmlFor="q" className="mb-1.5 block text-sm font-semibold">Name or email</label><input id="q" name="q" type="search" defaultValue={q} className="field" maxLength={80} /></div><Button type="submit">Search</Button></form>
      {rows.length ? <div className="overflow-x-auto"><table className="data-table min-w-[52rem]"><thead><tr><th scope="col">Name</th><th scope="col">Joined</th><th scope="col">Last active</th><th scope="col">Modules</th><th scope="col">XP</th><th scope="col">Role</th></tr></thead><tbody>{rows.map((u) => <tr key={u.id}><td><span className="font-semibold">{u.name}</span><br /><span className="text-muted">{u.email}</span></td><td className="whitespace-nowrap">{dateText(u.createdAt)}</td><td className="whitespace-nowrap">{u.lastActive ? dateText(u.lastActive) : "Never"}</td><td className="tabular-nums">{u.modules}</td><td className="tabular-nums">{u.xp}</td><td><RoleSelect key={u.role} userId={u.id} name={u.name} role={u.role} /></td></tr>)}</tbody></table></div> : <Empty title="No account matches" />}
      <div className="mt-6 flex gap-2">{page > 1 ? <LinkButton href={url(page - 1)}>Previous page</LinkButton> : null}{page * pageSize < total ? <LinkButton href={url(page + 1)}>Next page</LinkButton> : null}</div>
    </>
  );
}
