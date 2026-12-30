"use client";

import { useState } from "react";
import type { CommandEntry } from "@content/commands";
import type { ShellConfig } from "@/lib/sim/shell";
import { Terminal } from "@/components/lab/terminal";
import { cx } from "@/components/ui";

export function Practice({ machines, commands, initialQuery }: { machines: { id: "linux" | "windows"; title: string; shell: ShellConfig }[]; commands: CommandEntry[]; initialQuery: string }) {
  const first = commands.find((c) => c.name === initialQuery)?.system === "Windows" ? "windows" : "linux";
  const [active, setActive] = useState<"linux" | "windows">(first);
  const [query, setQuery] = useState(initialQuery);
  const q = query.trim().toLowerCase();
  const shown = commands.filter((c) => c.system.toLowerCase() === active && (!q || `${c.name} ${c.summary} ${c.group} ${c.examples.map((e) => e.join(" ")).join(" ")}`.toLowerCase().includes(q)));
  const groups = [...new Set(shown.map((c) => c.group))];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="xl:sticky xl:top-20 xl:self-start">
        <div role="tablist" aria-label="Practice machine" className="mb-3 flex gap-1">
          {machines.map((m) => <button key={m.id} role="tab" aria-selected={active === m.id} onClick={() => setActive(m.id)} className={cx("min-h-10 rounded-control px-4 text-[0.95rem] font-semibold", active === m.id ? "bg-card text-ink" : "text-muted hover:text-ink")}>{m.title}</button>)}
        </div>
        {machines.map((m) => <div key={m.id} hidden={active !== m.id}><Terminal config={m.shell} intro={m.id === "linux" ? "Practice freely. Reset restores the machine. Tab completes names, arrow keys recall commands." : "Command Prompt simulator. Type help to list the commands."} className="h-[30rem] xl:h-[calc(100dvh-13rem)]" /></div>)}
      </div>
      <section aria-labelledby="ref-title" className="min-w-0">
        <h2 id="ref-title" className="text-xl">Command reference</h2>
        <label htmlFor="ref-q" className="mb-1.5 mt-4 block text-sm font-semibold">Find a command</label>
        <input id="ref-q" type="search" className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or purpose, such as permissions" />
        {groups.length ? groups.map((g) => (
          <div key={g} className="mt-7">
            <h3 className="border-b border-edge pb-2 text-base text-soft">{g}</h3>
            <dl>
              {shown.filter((c) => c.group === g).map((c) => (
                <div key={c.name} className="border-b border-line py-3">
                  <dt className="flex flex-wrap items-baseline gap-x-3"><code className="font-mono font-semibold text-accent">{c.name}</code><span className="text-soft">{c.summary}</span></dt>
                  {c.examples.map(([ex, note]) => <dd key={ex} className="mt-1.5 flex flex-wrap items-baseline gap-x-3 text-sm"><code className="break-all font-mono">{ex}</code>{note ? <span className="text-muted">{note}</span> : null}</dd>)}
                </div>
              ))}
            </dl>
          </div>
        )) : <p className="mt-6 text-muted">No {active === "linux" ? "Linux" : "Windows"} command matches. Try the other machine or a different word.</p>}
      </section>
    </div>
  );
}
