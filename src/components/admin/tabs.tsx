"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

export function AdminTabs({ admin }: { admin: boolean }) {
  const path = usePathname();
  const tabs = [["/admin", "Activity"], ["/admin/content", "Content"], ["/admin/issues", "Problem reports"], ...(admin ? [["/admin/users", "Users"], ["/admin/audit", "Audit log"]] : [])];
  return (
    <nav aria-label="Administration" className="mb-8 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(([href, label]) => { const active = href === "/admin" ? path === href : path.startsWith(href!); return <Link key={href} href={href!} aria-current={active ? "page" : undefined} className={cx("whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[0.95rem] font-semibold", active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink")}>{label}</Link>; })}
    </nav>
  );
}
