import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Level } from "@/lib/sim/lab";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const buttonBase = "inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 py-2 text-[0.95rem] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55";
const buttonStyles = {
  primary: "bg-accent text-ground hover:bg-[#3ad9aa]",
  secondary: "border border-edge bg-card text-ink hover:border-muted",
  quiet: "text-soft hover:bg-card hover:text-ink",
  danger: "border border-bad/60 text-bad hover:bg-bad/10",
};
export type ButtonStyle = keyof typeof buttonStyles;

export function Button({ look = "secondary", className, type = "button", ...props }: ComponentProps<"button"> & { look?: ButtonStyle }) {
  return <button type={type} className={cx(buttonBase, buttonStyles[look], className)} {...props} />;
}

export function LinkButton({ look = "secondary", className, ...props }: ComponentProps<typeof Link> & { look?: ButtonStyle }) {
  return <Link className={cx(buttonBase, buttonStyles[look], className)} {...props} />;
}

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cx("rounded-panel border border-line bg-panel p-5 sm:p-6", className)} {...props} />;
}

export function Field({ label, hint, error, children, id }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && !error ? <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p> : null}
      {error ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-bad">{error}</p> : null}
    </div>
  );
}

const LEVELS: Record<Level, [string, number]> = { beginner: ["Beginner", 1], intermediate: ["Intermediate", 2], advanced: ["Advanced", 3], expert: ["Expert", 4] };

/** Four bars, filled to the level. The word carries the meaning, the bars make lists quick to scan. */
export function LevelTag({ level }: { level: Level }) {
  const [label, filled] = LEVELS[level];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-muted">
      <span aria-hidden className="flex items-end gap-[3px]">
        {[1, 2, 3, 4].map((n) => <span key={n} className={cx("w-[3px] rounded-[1px]", n <= filled ? "bg-signal-text" : "bg-edge")} style={{ height: 4 + n * 2 }} />)}
      </span>
      {label}
    </span>
  );
}

export function Meter({ value, label, className }: { value: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className={cx("h-1.5 overflow-hidden rounded-full bg-raised", className)}>
      <div className="h-full rounded-full bg-accent" style={{ width: `${v}%` }} />
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "good" | "bad" | "warn"; children: ReactNode; className?: string }) {
  const tones = { info: "border-signal/50 bg-signal/10", good: "border-accent/50 bg-accent/10", bad: "border-bad/50 bg-bad/10", warn: "border-warn/50 bg-warn/10" };
  return <div role={tone === "bad" ? "alert" : "status"} className={cx("rounded-control border px-4 py-3 text-[0.95rem] text-ink", tones[tone], className)}>{children}</div>;
}

export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 max-w-2xl break-words">
        <h1 className="text-[1.75rem] sm:text-[2rem]">{title}</h1>
        {children ? <div className="mt-2 text-muted">{children}</div> : null}
      </div>
      {action}
    </header>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-panel border border-dashed border-edge px-6 py-10">
      <p className="font-display text-lg font-bold">{title}</p>
      {children ? <p className="mt-1 max-w-prose text-muted">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const dateText = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d));
export const dateTime = (d: Date | string) => `${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(d))} UTC`;
