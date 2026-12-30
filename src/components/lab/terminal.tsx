"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Shell, type ShellConfig } from "@/lib/sim/shell";
import { cx } from "@/components/ui";

type Entry = { id: number; prompt: string; line: string; output: string };

/** Completes command names, then file names in the directory being typed. */
function complete(shell: Shell, text: string): { text: string; options: string[] } {
  const words = text.split(" ");
  const last = words.at(-1) ?? "";
  const sep = shell.os === "windows" ? "\\" : "/";
  let options: string[];
  let head = "";
  if (words.length === 1) options = Object.keys(shell.commands).filter((c) => c.startsWith(last));
  else {
    const i = Math.max(last.lastIndexOf("/"), last.lastIndexOf("\\"));
    head = last.slice(0, i + 1);
    const stub = last.slice(i + 1);
    const dir = shell.node(head || ".");
    if (!dir || dir.kind !== "dir" || !shell.allowed(dir, 4)) return { text, options: [] };
    options = [...dir.children].filter(([n]) => n.toLowerCase().startsWith(stub.toLowerCase()) && (stub.startsWith(".") || !n.startsWith("."))).map(([n, c]) => n + (c.kind === "dir" ? sep : ""));
  }
  if (!options.length) return { text, options };
  let common = options[0]!;
  for (const o of options) while (!o.startsWith(common)) common = common.slice(0, -1);
  const done = options.length === 1 && !common.endsWith(sep) ? `${common} ` : common;
  return { text: common ? [...words.slice(0, -1), head + done].join(" ") : text, options };
}

export function Terminal({ config, intro, onTranscript, className, autoFocus, demo }: { config: ShellConfig; intro?: string; demo?: string[]; onTranscript?: (lines: string[]) => void; className?: string; autoFocus?: boolean }) {
  const [version, setVersion] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new version means a new machine
  const shell = useMemo(() => new Shell(config), [config, version]);
  // Commands shown as already run. They only read, so they do not change the machine.
  const [entries, setEntries] = useState<Entry[]>(() => {
    const example = new Shell(config);
    return (demo ?? []).map((command, i) => ({ id: -1 - i, prompt: example.prompt, line: command, output: example.run(command).output }));
  });
  const [line, setLine] = useState("");
  const [prompt, setPrompt] = useState(() => new Shell(config).prompt);
  const [recall, setRecall] = useState<number | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const transcript = useRef<string[]>([]);
  const counter = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [entries, options]);

  const run = useCallback(() => {
    const before = shell.prompt;
    const result = shell.run(line);
    if (line.trim()) {
      transcript.current.push(line.slice(0, 500));
      onTranscript?.([...transcript.current]);
    }
    setEntries((old) => (result.clear ? [] : [...old, { id: ++counter.current, prompt: before, line, output: result.output }].slice(-200)));
    setLine("");
    setRecall(null);
    setOptions([]);
    setPrompt(shell.prompt);
  }, [line, onTranscript, shell]);

  const reset = () => {
    transcript.current = [];
    onTranscript?.([]);
    setEntries([]);
    setLine("");
    setOptions([]);
    setPrompt(new Shell(config).prompt);
    setVersion((v) => v + 1);
    input.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      run();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const h = shell.history;
      if (!h.length) return;
      e.preventDefault();
      const at = e.key === "ArrowUp" ? Math.max(0, (recall ?? h.length) - 1) : (recall ?? h.length) + 1;
      setRecall(at >= h.length ? null : at);
      setLine(at >= h.length ? "" : h[at]!);
    } else if (e.key === "Tab" && !e.shiftKey && line.trim()) {
      // An empty prompt lets Tab move on, so keyboard users are never trapped here.
      e.preventDefault();
      const c = complete(shell, line);
      setLine(c.text);
      setOptions(c.options.length > 1 ? c.options : []);
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setEntries([]);
    } else if (e.key === "Escape") input.current?.blur();
  };

  return (
    <div className={cx("flex min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-[#070a0e]", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-1.5">
        <p className="truncate font-mono text-sm text-soft">{config.host}</p>
        <button type="button" onClick={reset} className="inline-flex min-h-8 items-center gap-1.5 rounded-control px-2 text-sm text-muted hover:text-ink"><RotateCcw className="size-3.5" aria-hidden />Reset</button>
      </div>
      {/* Clicking the empty area focuses the prompt. Keyboard users reach it directly. */}
      <div ref={scroller} onClick={() => { if (!window.getSelection()?.toString()) input.current?.focus(); }} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 font-mono text-[0.875rem] leading-[1.55]">
        {intro ? <p className="mb-2 whitespace-pre-wrap text-muted">{intro}</p> : null}
        <div role="log" aria-label={`${config.host} output`}>
          {entries.map((e) => (
            <div key={e.id} className="mb-1">
              <p className="whitespace-pre-wrap break-all"><span className="text-accent">{e.prompt}</span> {e.line}</p>
              {e.output ? <pre className="whitespace-pre-wrap break-words font-mono text-soft">{e.output}</pre> : null}
            </div>
          ))}
        </div>
        <div className="flex items-baseline gap-2">
          <label htmlFor={id} className="shrink-0 text-accent"><span className="sr-only">Command prompt </span>{prompt}</label>
          <input ref={input} id={id} value={line} onChange={(e) => { setLine(e.target.value); setOptions([]); }} onKeyDown={onKeyDown} maxLength={500} autoFocus={autoFocus} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" className="min-w-0 flex-1 bg-transparent font-mono text-ink caret-accent outline-none max-sm:text-base" />
        </div>
        {options.length ? <p className="mt-1 text-muted">{options.slice(0, 40).join("  ")}</p> : null}
      </div>
    </div>
  );
}
