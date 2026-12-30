import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { LinkButton } from "@/components/ui";
import { getUser } from "@/lib/auth/session";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  return (
    <>
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Logo />
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          {user ? <LinkButton look="primary" href="/dashboard">Open dashboard</LinkButton> : <><LinkButton look="quiet" href="/login">Sign in</LinkButton><LinkButton look="secondary" href="/register">Create account</LinkButton></>}
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="mx-auto mt-24 flex max-w-7xl flex-wrap justify-between gap-x-10 gap-y-4 border-t border-line px-5 py-8 text-sm text-muted sm:px-8">
        <p className="max-w-lg">CyberLab is an independent learning project. All companies, people, hosts and incidents in its labs are invented.</p>
        <p className="flex gap-5"><Link className="hover:text-ink" href="/privacy">Privacy</Link><a className="hover:text-ink" href="https://github.com/ijlaltauqir/cyberlab-learning-platform">Source code</a></p>
      </footer>
    </>
  );
}
