"use client";

import { useState } from "react";
import { cx } from "@/components/ui";

export function Documents({ documents }: { documents: { name: string; body: string }[] }) {
  const [active, setActive] = useState(0);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {documents.length > 1 ? (
        <div role="tablist" aria-label="Files" className="flex gap-1 overflow-x-auto border-b border-line px-3 pt-2">
          {documents.map((d, i) => (
            <button key={d.name} role="tab" aria-selected={i === active} onClick={() => setActive(i)} className={cx("whitespace-nowrap rounded-t-control px-3 py-2 font-mono text-sm", i === active ? "bg-card text-ink" : "text-muted hover:text-ink")}>{d.name}</button>
          ))}
        </div>
      ) : null}
      <pre tabIndex={0} aria-label={documents[active]!.name} className="min-h-0 flex-1 overflow-auto p-4 font-mono text-[0.875rem] leading-relaxed text-soft">{documents[active]!.body}</pre>
    </div>
  );
}
