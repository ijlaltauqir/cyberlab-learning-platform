import { LinkButton } from "@/components/ui";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl px-6 py-24">
      <Logo />
      <h1 className="mt-10 text-3xl">This page does not exist</h1>
      <p className="mt-3 text-muted">The address may have changed, or your account may not have access to it.</p>
      <div className="mt-6 flex gap-3"><LinkButton look="primary" href="/dashboard">Go to the dashboard</LinkButton><LinkButton href="/">Home page</LinkButton></div>
    </main>
  );
}
