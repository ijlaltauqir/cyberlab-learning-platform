"use client";

import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { useId, useState } from "react";
import type { PublicTask } from "@/lib/sim/lab";
import type { Submission } from "@/lib/sim/grade";
import { Button, cx } from "@/components/ui";

export type TaskView = { task: PublicTask; index: number; solved: boolean; explanation?: string; hint?: string; feedback?: string; busy: boolean };

export function TaskCard({ view, onSubmit, onHint }: { view: TaskView; onSubmit: (s: Submission) => void; onHint: () => void }) {
  const { task, index, solved, explanation, hint, feedback, busy } = view;
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<string | null>(null);
  const [lines, setLines] = useState(task.kind === "order" ? task.lines : []);
  const id = useId();

  const move = (from: number, to: number) => setLines((old) => {
    const next = [...old];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    return next;
  });
  const submit = () => {
    if (task.kind === "answer") onSubmit({ answer: text });
    else if (task.kind === "choice") onSubmit({ answer: choice ?? "" });
    else if (task.kind === "order") onSubmit({ order: lines });
    else onSubmit({});
  };
  const ready = task.kind === "answer" ? text.trim() !== "" : task.kind === "choice" ? choice !== null : true;

  return (
    <li className="border-t border-line py-5 first:border-t-0 first:pt-0">
      <div className="flex gap-3">
        <span aria-hidden className={cx("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-sm font-bold", solved ? "border-accent bg-accent text-ground" : "border-edge text-muted")}>{solved ? <Check className="size-3.5" strokeWidth={3.5} /> : index + 1}</span>
        <div className="min-w-0 flex-1">
          <p id={`${id}-q`} className="font-medium">{solved ? <span className="sr-only">Solved: </span> : null}<Inline text={task.prompt} /></p>
          {solved ? (explanation ? <p className="mt-2 text-[0.95rem] text-soft"><Inline text={explanation} /></p> : null) : (
            <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              {task.kind === "answer" ? <input aria-labelledby={`${id}-q`} className="field font-mono" value={text} onChange={(e) => setText(e.target.value)} placeholder={task.placeholder} maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} /> : null}
              {task.kind === "choice" ? (
                <fieldset aria-labelledby={`${id}-q`} className="space-y-1.5">
                  {task.options.map((o) => (
                    <label key={o} className={cx("flex cursor-pointer gap-3 rounded-control border px-3 py-2 text-[0.95rem]", choice === o ? "border-accent bg-accent/10" : "border-line hover:border-edge")}>
                      <input type="radio" name={id} className="mt-1 size-4 shrink-0 accent-accent" checked={choice === o} onChange={() => setChoice(o)} />
                      <span className="min-w-0 break-words">{o}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              {task.kind === "order" ? (
                <ol aria-labelledby={`${id}-q`} className="space-y-1">
                  {lines.map((l, i) => (
                    <li key={l} className="flex items-center gap-1 rounded-control border border-line bg-ground pl-3">
                      <code className="min-w-0 flex-1 whitespace-pre-wrap break-words py-1.5 font-mono text-sm">{l}</code>
                      <button type="button" aria-label={`Move up: ${l}`} disabled={i === 0} onClick={() => move(i, i - 1)} className="flex size-9 shrink-0 items-center justify-center text-muted hover:text-ink disabled:opacity-25"><ArrowUp className="size-4" /></button>
                      <button type="button" aria-label={`Move down: ${l}`} disabled={i === lines.length - 1} onClick={() => move(i, i + 1)} className="flex size-9 shrink-0 items-center justify-center text-muted hover:text-ink disabled:opacity-25"><ArrowDown className="size-4" /></button>
                    </li>
                  ))}
                </ol>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" look="primary" disabled={busy || !ready}>{busy ? "Checking" : task.kind === "goal" ? "Check my work" : "Check answer"}</Button>
                {hint ? null : <Button look="quiet" onClick={onHint} disabled={busy}>Show a hint (costs 5 XP)</Button>}
              </div>
              <div aria-live="polite">
                {feedback ? <p className="text-[0.95rem] text-warn">{feedback}</p> : null}
                {hint ? <p className="mt-1 text-[0.95rem] text-soft"><strong className="text-ink">Hint:</strong> <Inline text={hint} /></p> : null}
              </div>
            </form>
          )}
        </div>
      </div>
    </li>
  );
}

/** Renders `code` spans. Task text comes from the repository, and is still treated as plain text. */
export function Inline({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((part, i) => (part.startsWith("`") && part.endsWith("`") ? <code key={i} className="rounded-[3px] bg-card px-1 font-mono text-[0.9em] text-ink break-words">{part.slice(1, -1)}</code> : part))}</>;
}
