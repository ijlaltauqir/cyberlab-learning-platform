import { Check, Lock } from "lucide-react";
import Link from "next/link";
import type { Level } from "@/lib/sim/lab";
import { cx, LevelTag, Meter } from "./ui";

export type MapNode = { slug: string; title: string; level: Level; requires: string[]; completed: boolean; unlocked: boolean; percent: number };

/** Column = the longest chain of prerequisites before a module. */
function layout(nodes: MapNode[]) {
  const by = new Map(nodes.map((n) => [n.slug, n]));
  const depth = new Map<string, number>();
  const measure = (slug: string, trail: Set<string>): number => {
    const known = depth.get(slug);
    if (known !== undefined) return known;
    if (trail.has(slug)) return 0;
    const reqs = (by.get(slug)?.requires ?? []).filter((r) => by.has(r));
    const d = reqs.length ? 1 + Math.max(...reqs.map((r) => measure(r, new Set(trail).add(slug)))) : 0;
    depth.set(slug, d);
    return d;
  };
  nodes.forEach((n) => measure(n.slug, new Set()));
  const columns: MapNode[][] = [];
  for (const n of nodes) (columns[depth.get(n.slug)!] ??= []).push(n);
  const pos = new Map<string, { x: number; y: number; row: number }>();
  const rows = Math.max(...columns.map((c) => c.length), 1);
  columns.forEach((col, x) => col.forEach((n, i) => pos.set(n.slug, { x, y: ((i + 0.5) / col.length) * rows, row: i })));
  return { columns, pos, rows };
}

/**
 * The curriculum drawn as a network diagram: modules are nodes, prerequisites are links, and a link
 * lights up when its module is complete. Small screens get the same information as a list.
 */
export function CurriculumMap({ nodes, linked = true }: { nodes: MapNode[]; linked?: boolean }) {
  if (!nodes.length) return null;
  const { columns, pos, rows } = layout(nodes);
  const cols = columns.length;
  const height = rows * 112;
  const cell = 100 / cols;
  const nodeWidth = cell * 0.8;
  const links = nodes.flatMap((n) => n.requires.filter((r) => pos.has(r)).map((r) => ({ from: r, to: n.slug, lit: nodes.find((x) => x.slug === r)!.completed })));

  const body = (n: MapNode) => (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="font-display text-[0.92rem] font-bold leading-tight">{n.title}</span>
        {n.completed ? <Check aria-label="Completed" className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={3} /> : !n.unlocked ? <Lock aria-label="Locked" className="mt-0.5 size-3.5 shrink-0 text-muted" /> : null}
      </span>
      {n.percent > 0 && !n.completed ? <Meter value={n.percent} label={`${n.title} progress`} className="mt-2" /> : <span className="mt-1.5 block"><LevelTag level={n.level} /></span>}
    </>
  );
  const box = (n: MapNode) => cx("block rounded-panel border px-3 py-2.5", n.completed ? "border-accent/70 bg-accent-deep/60" : n.unlocked ? "border-edge bg-card" : "border-line bg-panel text-soft", linked && "hover:border-accent");
  const item = (n: MapNode) => (linked ? <Link href={`/modules/${n.slug}`} className={box(n)}>{body(n)}</Link> : <div className={box(n)}>{body(n)}</div>);

  return (
    <>
      <div className="relative hidden lg:block" style={{ height }}>
        <svg aria-hidden className="absolute inset-0 size-full" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none">
          {links.sort((a, b) => Number(a.lit) - Number(b.lit)).map(({ from, to, lit }) => {
            const a = pos.get(from)!;
            const b = pos.get(to)!;
            const [x1, x2] = [a.x * cell + nodeWidth, b.x * cell];
            const [y1, y2] = [a.y * 112, b.y * 112];
            // Each source row bends at its own offset, so parallel links stay apart.
            const mid = x2 - (cell - nodeWidth) * (0.35 + 0.18 * a.row);
            return <path key={`${from}-${to}`} d={`M${x1} ${y1}H${mid}V${y2}H${x2}`} fill="none" stroke={lit ? "var(--color-accent)" : "var(--color-edge)"} strokeWidth={lit ? 2 : 1.5} vectorEffect="non-scaling-stroke" />;
          })}
        </svg>
        <ul>
          {nodes.map((n) => {
            const p = pos.get(n.slug)!;
            return <li key={n.slug} className="absolute -translate-y-1/2" style={{ left: `${p.x * cell}%`, top: p.y * 112, width: `${nodeWidth}%` }}>{item(n)}</li>;
          })}
        </ul>
      </div>
      <ol className="space-y-2 lg:hidden">
        {columns.flat().map((n) => (
          <li key={n.slug} style={{ marginLeft: `${Math.min(pos.get(n.slug)!.x, 4) * 0.75}rem` }}>
            {item(n)}
          </li>
        ))}
      </ol>
    </>
  );
}
