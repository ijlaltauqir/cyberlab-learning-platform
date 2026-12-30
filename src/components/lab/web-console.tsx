"use client";

import { useId, useState } from "react";
import type { Workspace } from "@/lib/sim/lab";
import { send, type WebRequest, type WebResponse } from "@/lib/sim/web";
import { Button, cx } from "@/components/ui";

export function WebConsole({ data, onRequests }: { data: Extract<Workspace, { type: "web" }>; onRequests: (requests: WebRequest[]) => void }) {
  const [method, setMethod] = useState(data.start.method);
  const [path, setPath] = useState(data.start.path);
  const [body, setBody] = useState(data.start.body ?? "");
  const [fixed, setFixed] = useState(false);
  const [history, setHistory] = useState<WebRequest[]>([]);
  const [response, setResponse] = useState<WebResponse | null>(null);
  const id = useId();

  const submit = () => {
    const request: WebRequest = { method, path, ...(method === "POST" ? { body } : {}), ...(fixed ? { fixed: true } : {}) };
    setResponse(send(data.scenario, request, history));
    const next = [...history, request].slice(-60);
    setHistory(next);
    onRequests(next);
  };

  return (
    <div className="h-full overflow-auto p-4">
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-3">
        <div className="flex gap-2">
          <div className="w-28 shrink-0">
            <label htmlFor={`${id}-m`} className="mb-1.5 block text-sm font-semibold">Method</label>
            <select id={`${id}-m`} className="field font-mono" value={method} onChange={(e) => setMethod(e.target.value as "GET" | "POST")}><option>GET</option><option>POST</option></select>
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-p`} className="mb-1.5 block text-sm font-semibold">Path</label>
            <input id={`${id}-p`} className="field font-mono" value={path} onChange={(e) => setPath(e.target.value)} maxLength={600} spellCheck={false} autoCapitalize="none" autoComplete="off" />
          </div>
        </div>
        {method === "POST" ? (
          <div>
            <label htmlFor={`${id}-b`} className="mb-1.5 block text-sm font-semibold">Form body</label>
            <textarea id={`${id}-b`} className="field min-h-20 font-mono" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} spellCheck={false} autoCapitalize="none" />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-10 items-center gap-2.5 text-[0.95rem]"><input type="checkbox" className="size-4 accent-accent" checked={fixed} onChange={(e) => setFixed(e.target.checked)} />Fixed version</label>
          <Button type="submit" look="primary">Send request</Button>
        </div>
      </form>

      <div aria-live="polite" className="mt-5">
        {response ? (
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-sm font-semibold">Response <span className={cx("ml-1 font-mono", response.status < 400 ? "text-accent" : "text-warn")}>{response.status}</span></p>
              <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-control border border-line bg-ground p-3 font-mono text-sm">{response.body}</pre>
            </div>
            {response.trace.length ? (
              <div>
                <p className="mb-1.5 text-sm font-semibold">What the server did</p>
                <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-control border border-line bg-ground p-3 font-mono text-sm text-warn">{response.trace.join("\n")}</pre>
              </div>
            ) : null}
          </div>
        ) : <p className="text-muted">Send the request to see the response and what the server did with it.</p>}
      </div>
    </div>
  );
}
