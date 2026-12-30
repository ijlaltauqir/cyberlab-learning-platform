import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-8 sm:py-14">
      <Logo />
      <div className="mt-10">{children}</div>
    </main>
  );
}
