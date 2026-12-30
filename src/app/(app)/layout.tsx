import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { MobileNav, SearchBox, SideNav } from "@/components/nav";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const nav = { staff: can(user.role, "activity:read"), name: user.name };
  return (
    <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line lg:flex">
        <div className="px-6 py-5"><Logo href="/dashboard" /></div>
        <div className="min-h-0 flex-1"><SideNav {...nav} /></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-15 items-center gap-3 border-b border-line bg-ground px-4 py-2.5 sm:px-8">
          <MobileNav {...nav} />
          <SearchBox />
        </header>
        <main id="main" className="mx-auto w-full max-w-[84rem] px-4 py-7 sm:px-8 sm:py-9">{children}</main>
      </div>
    </div>
  );
}
