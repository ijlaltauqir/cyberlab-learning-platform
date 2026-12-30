"use client";

import { Award, BarChart3, BookOpen, Bookmark, Compass, LayoutDashboard, LogOut, Menu, Route, Search, Settings, ShieldCheck, SquareTerminal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authApi } from "@/lib/client-api";
import { cx } from "./ui";

const MAIN = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }, { href: "/paths", label: "Learning paths", icon: Route }, { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/terminal", label: "Terminal", icon: SquareTerminal }, { href: "/challenges", label: "Labs and challenges", icon: Compass },
];
const OWN = [{ href: "/progress", label: "Progress", icon: BarChart3 }, { href: "/achievements", label: "Achievements", icon: Award }, { href: "/bookmarks", label: "Bookmarks", icon: Bookmark }];

function Items({ items, path }: { items: typeof MAIN; path: string }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(`${href}/`) || (href === "/courses" && path.startsWith("/modules")) || (href === "/challenges" && path.startsWith("/labs"));
        return <li key={href}><Link href={href} aria-current={active ? "page" : undefined} className={cx("flex min-h-10 items-center gap-3 rounded-control px-3 text-[0.95rem] font-medium", active ? "bg-card text-ink" : "text-muted hover:bg-panel hover:text-ink")}><Icon aria-hidden className={cx("size-[1.1rem]", active && "text-accent")} />{label}</Link></li>;
      })}
    </ul>
  );
}

export function SideNav({ staff, name }: { staff: boolean; name: string }) {
  const path = usePathname();
  const router = useRouter();
  const signOut = async () => {
    await authApi("/sign-out").catch(() => undefined);
    router.replace("/login");
    router.refresh();
  };
  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-3 pb-4">
      <nav aria-label="Learn"><Items items={MAIN} path={path} /></nav>
      <nav aria-label="Your record"><p className="mb-1 px-3 text-sm text-muted">Your record</p><Items items={OWN} path={path} /></nav>
      <nav aria-label="Account" className="mt-auto border-t border-line pt-4">
        {staff ? <Items items={[{ href: "/admin", label: "Administration", icon: ShieldCheck }]} path={path} /> : null}
        <Link href="/profile" aria-current={path === "/profile" ? "page" : undefined} className={cx("flex min-h-10 items-center gap-3 rounded-control px-3 text-[0.95rem] font-medium", path === "/profile" ? "bg-card text-ink" : "text-muted hover:bg-panel hover:text-ink")}>
          <span aria-hidden className="flex size-[1.35rem] items-center justify-center rounded-full bg-signal-text text-xs font-bold text-ground">{name.trim()[0]?.toUpperCase()}</span><span className="truncate">{name}</span>
        </Link>
        <Items items={[{ href: "/settings", label: "Settings", icon: Settings }]} path={path} />
        <button type="button" onClick={signOut} className="flex min-h-10 w-full items-center gap-3 rounded-control px-3 text-[0.95rem] font-medium text-muted hover:bg-panel hover:text-ink"><LogOut aria-hidden className="size-[1.1rem]" />Sign out</button>
      </nav>
    </div>
  );
}

export function MobileNav(props: { staff: boolean; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  useEffect(() => dialog.current?.close(), [path]);
  return (
    <>
      <button type="button" aria-label="Open menu" onClick={() => dialog.current?.showModal()} className="flex size-10 items-center justify-center rounded-control text-soft hover:bg-card lg:hidden"><Menu className="size-5" /></button>
      <dialog ref={dialog} aria-label="Menu" onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }} className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-line bg-ground text-ink">
        <div className="flex h-full flex-col">
          <div className="flex justify-end p-2"><button type="button" aria-label="Close menu" onClick={() => dialog.current?.close()} className="flex size-10 items-center justify-center rounded-control text-soft hover:bg-card"><X className="size-5" /></button></div>
          <div className="min-h-0 flex-1"><SideNav {...props} /></div>
        </div>
      </dialog>
    </>
  );
}

export function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form role="search" className="relative min-w-0 max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }}>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input type="search" aria-label="Search lessons, labs and commands" placeholder="Search lessons, labs, commands" className="field py-2 pl-9" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
    </form>
  );
}
