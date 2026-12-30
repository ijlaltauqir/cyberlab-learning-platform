"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { api, messageOf } from "@/lib/client-api";
import type { Submission } from "@/lib/sim/grade";
import type { WebRequest } from "@/lib/sim/web";
import type { LabView, SubmitResult } from "@/lib/services/labs";
import { OutcomeNote } from "@/components/learn/outcome";
import { cx, LinkButton, Notice } from "@/components/ui";
import { Dataset } from "./dataset";
import { Documents } from "./documents";
import { Inline, TaskCard } from "./tasks";
import { Terminal } from "./terminal";
import { WebConsole } from "./web-console";

const RETRY = ["Not yet. Look at the evidence again.", "Not quite. Check the exact wording of the task.", "That is not it. A hint is available if you are stuck."];

export function LabClient({ view, back, brief }: { view: LabView; back: { href: string; label: string }; brief: React.ReactNode }) {
  const router = useRouter();
  const { lab } = view;
  const [state, setState] = useState(view.state);
  const [hints, setHints] = useState<Record<string, string>>(() => Object.fromEntries(lab.tasks.flatMap((t) => (t.hint ? [[t.id, t.hint]] : []))));
  const [explanations, setExplanations] = useState<Record<string, string>>(() => Object.fromEntries(lab.tasks.flatMap((t) => (t.explanation ? [[t.id, t.explanation]] : []))));
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [debrief, setDebrief] = useState(view.debrief);
  const [last, setLast] = useState<SubmitResult["outcome"]>(null);
  const [tab, setTab] = useState(0);
  const transcript = useRef<string[]>([]);
  const requests = useRef<WebRequest[]>([]);
  const onTranscript = useCallback((lines: string[]) => { transcript.current = lines; }, []);

  const submit = async (taskId: string, submission: Submission) => {
    const task = lab.tasks.find((t) => t.id === taskId)!;
    const body: Submission = task.kind === "goal" ? (task.via === "web" ? { requests: requests.current } : { transcript: transcript.current }) : submission;
    if (body.transcript && body.transcript.length > 200) {
      setFeedback((f) => ({ ...f, [taskId]: "This session has more than 200 commands. Reset the terminal and repeat only the steps you need." }));
      return;
    }
    setBusy(taskId);
    try {
      const r = await api<SubmitResult>(`/labs/${lab.slug}`, { method: "POST", body: { taskId, ...body } });
      setState(r.state);
      if (r.right) {
        setExplanations((e) => ({ ...e, [taskId]: r.explanation ?? "" }));
        setFeedback((f) => ({ ...f, [taskId]: "" }));
        setLast(r.outcome);
        if (r.debrief) setDebrief(r.debrief);
        if (r.state.completed) router.refresh();
      } else {
        setFeedback((f) => ({ ...f, [taskId]: task.kind === "goal" ? "The simulated system is not in the required state yet." : task.kind === "order" ? "The order is not right yet." : RETRY[r.state.attempts % RETRY.length]! }));
      }
    } catch (error) {
      setFeedback((f) => ({ ...f, [taskId]: messageOf(error) }));
    } finally {
      setBusy(null);
    }
  };

  const reveal = async (taskId: string) => {
    setBusy(taskId);
    try {
      const { hint } = await api<{ hint: string }>(`/labs/${lab.slug}/hint`, { method: "POST", body: { taskId } });
      setHints((h) => ({ ...h, [taskId]: hint }));
    } catch (error) {
      setFeedback((f) => ({ ...f, [taskId]: messageOf(error) }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(22rem,5fr)_7fr]">
      <div className="min-w-0">
        {brief}
        <h2 className="mb-4 mt-8 text-xl">Tasks <span className="ml-1 font-sans text-base font-normal text-muted">{state.solved.length} of {lab.tasks.length} solved</span></h2>
        <ol>
          {lab.tasks.map((task, index) => (
            <TaskCard key={task.id} view={{ task, index, solved: state.solved.includes(task.id), explanation: explanations[task.id], hint: hints[task.id], feedback: feedback[task.id], busy: busy === task.id }} onSubmit={(s) => submit(task.id, s)} onHint={() => reveal(task.id)} />
          ))}
        </ol>
        <div aria-live="polite" className="mt-4 space-y-4">
          {last ? <OutcomeNote outcome={last} /> : null}
          {debrief && state.completed ? (
            <Notice tone="good">
              <p className="font-display text-lg font-bold">Lab complete</p>
              <p className="mt-1 text-soft"><Inline text={debrief} /></p>
              <LinkButton look="primary" href={back.href} className="mt-3">{back.label}</LinkButton>
            </Notice>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 xl:sticky xl:top-20 xl:h-[calc(100dvh-7rem)]">
        <div className="flex h-[34rem] flex-col overflow-hidden rounded-panel border border-line bg-panel xl:h-full">
          {lab.workspaces.length > 1 ? (
            <div role="tablist" aria-label="Workspace" className="flex gap-1 border-b border-line px-3 pt-2">
              {lab.workspaces.map((w, i) => <button key={w.title} role="tab" aria-selected={i === tab} onClick={() => setTab(i)} className={cx("rounded-t-control px-3 py-2 text-sm font-semibold", i === tab ? "bg-card text-ink" : "text-muted hover:text-ink")}>{w.title}</button>)}
            </div>
          ) : null}
          {lab.workspaces.map((w, i) => (
            // Hidden tabs stay mounted, so a terminal keeps its session.
            <div key={w.title} hidden={i !== tab} className="min-h-0 flex-1">
              {w.type === "terminal" ? <Terminal config={w.shell} onTranscript={onTranscript} intro="Simulated machine. Type help to list the commands." className="h-full rounded-none border-0" /> : null}
              {w.type === "dataset" ? <Dataset data={w} /> : null}
              {w.type === "web" ? <WebConsole data={w} onRequests={(r) => { requests.current = r; }} /> : null}
              {w.type === "documents" ? <Documents documents={w.documents} /> : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
