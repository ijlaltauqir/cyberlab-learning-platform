import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight">
      <svg viewBox="0 0 32 24" width="30" height="22" aria-hidden>
        <path d="M5 5h10v14h12" fill="none" stroke="var(--color-accent)" strokeWidth="2.6" />
        <circle cx="5" cy="5" r="3.8" fill="var(--color-accent)" />
        <circle cx="27" cy="19" r="3.6" fill="var(--color-ground)" stroke="var(--color-accent)" strokeWidth="2.4" />
        <circle cx="27" cy="5" r="2.6" fill="var(--color-signal)" />
      </svg>
      CyberLab
    </Link>
  );
}
