"use client";

import { useId, useState } from "react";
import { runFilter } from "@/lib/sim/filter";
import type { Workspace } from "@/lib/sim/lab";
import { Button } from "@/components/ui";

export function Dataset({ data }: { data: Extract<Workspace, { type: "dataset" }> }) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const id = useId();
  const result = runFilter(data.rows, query, { columns: data.columns.map((c) => c.key), aliases: data.aliases });
  const apply = (q: string) => {
    setDraft(q);
    setQuery(q);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <form onSubmit={(e) => { e.preventDefault(); setQuery(draft); }} className="border-b border-line p-4">
        <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">Filter {data.title}</label>
        <div className="flex gap-2">
          <input id={id} className="field font-mono text-sm max-sm:text-base" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={data.placeholder} maxLength={300} spellCheck={false} autoCapitalize="none" autoComplete="off" aria-invalid={Boolean(result.error)} aria-describedby={`${id}-status`} />
          <Button type="submit" look="primary">Apply</Button>
          <Button onClick={() => apply("")} disabled={!query && !draft}>Clear</Button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <p id={`${id}-status`} role="status" className={result.error ? "text-bad" : "text-soft"}>{result.error ?? `${result.rows.length} of ${data.rows.length} rows`}</p>
          <span className="text-muted">Try:</span>
          {data.examples.map((e) => <button key={e} type="button" onClick={() => apply(e)} className="rounded-control font-mono text-[0.8rem] text-signal-text hover:underline">{e}</button>)}
        </div>
      </form>
      <div className="min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label={`${data.title} rows`}>
        <table className="w-full border-collapse font-mono text-[0.8rem]">
          <thead className="sticky top-0 bg-panel">
            <tr>{data.columns.map((c) => <th key={c.key} scope="col" className="whitespace-nowrap border-b border-edge px-3 py-2 text-left font-sans font-semibold text-muted">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {result.rows.slice(0, 400).map((row, i) => (
              <tr key={i} className="border-b border-line/70 odd:bg-panel/40">
                {data.columns.map((c) => <td key={c.key} className={c.wide ? "min-w-72 px-3 py-1.5 align-top break-words" : "whitespace-nowrap px-3 py-1.5 align-top"}>{row[c.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!result.error && result.rows.length === 0 ? <p className="p-4 text-muted">No rows match this filter.</p> : null}
      </div>
    </div>
  );
}
