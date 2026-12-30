"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, messageOf } from "@/lib/client-api";
import type { PublicQuiz, QuizResult } from "@/lib/services/quizzes";
import { Button, cx, Notice } from "@/components/ui";
import { OutcomeNote } from "./outcome";

export function Quiz({ quiz, onPassLabel }: { quiz: PublicQuiz; onPassLabel?: React.ReactNode }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<number, string[]>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const answered = quiz.questions.filter((q) => answers[q.id]?.length).length;

  const choose = (id: number, option: string, multiple: boolean) => setAnswers((a) => {
    const now = a[id] ?? [];
    return { ...a, [id]: multiple ? (now.includes(option) ? now.filter((x) => x !== option) : [...now, option]) : [option] };
  });
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<QuizResult>(`/quizzes/${quiz.id}`, { method: "POST", body: { answers } });
      setResult(r);
      if (r.passed) router.refresh();
      top.current?.scrollIntoView({ block: "center" });
      top.current?.focus({ preventScroll: true });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const retry = () => {
    setResult(null);
    setAnswers({});
  };

  return (
    <div>
      <div ref={top} tabIndex={-1} className="outline-none">
        {result ? (
          <div className="mb-6 space-y-3">
            <Notice tone={result.passed ? "good" : "warn"}>
              <p className="font-display text-lg font-bold">{result.passed ? "Passed" : "Not passed yet"}: {result.scorePercent}%</p>
              <p className="text-soft">{result.passed ? "Read the explanations below, especially for anything you were unsure about." : quiz.kind === "check" ? "The explanations below show what to revisit. Then try again." : `You need ${quiz.passPercent}%. Questions marked below were wrong. Review those topics before the next attempt.`}</p>
            </Notice>
            {result.outcome ? <OutcomeNote outcome={result.outcome} /> : null}
          </div>
        ) : null}
      </div>
      <ol className="space-y-8">
        {quiz.questions.map((q, i) => {
          const mark = result?.questions.find((x) => x.id === q.id);
          return (
            <li key={q.id}>
              <fieldset disabled={Boolean(result)}>
                <legend className="mb-3 font-semibold">
                  <span className="mr-2 text-muted">{i + 1}.</span>{q.prompt}
                  {q.multiple ? <span className="ml-2 font-normal text-muted">Choose all that apply.</span> : null}
                  {mark ? <span className={cx("ml-2", mark.right ? "text-accent" : "text-warn")}>{mark.right ? "Right" : "Wrong"}</span> : null}
                </legend>
                <div className="space-y-1.5">
                  {q.options.map((o) => {
                    const picked = answers[q.id]?.includes(o.id) ?? false;
                    const correct = mark?.correct?.includes(o.id);
                    return (
                      <label key={o.id} className={cx("flex gap-3 rounded-control border px-3.5 py-2.5", correct ? "border-accent bg-accent/10" : picked && mark ? "border-warn bg-warn/10" : picked ? "border-signal bg-signal/10" : "border-line", !result && "cursor-pointer hover:border-edge")}>
                        <input type={q.multiple ? "checkbox" : "radio"} name={`q-${q.id}`} className="mt-1 size-4 shrink-0 accent-accent" checked={picked} onChange={() => choose(q.id, o.id, q.multiple)} />
                        <span className="min-w-0 break-words">{o.text}{correct ? <span className="sr-only"> (correct answer)</span> : null}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {mark?.explanation ? <p className="mt-3 text-soft">{mark.explanation}</p> : null}
            </li>
          );
        })}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        {result ? (result.passed ? onPassLabel : <Button look="primary" onClick={retry}>Try again</Button>) : <Button look="primary" disabled={busy || answered < quiz.questions.length} onClick={submit}>{busy ? "Marking" : "Submit answers"}</Button>}
        {!result ? <p className="text-sm text-muted">{answered} of {quiz.questions.length} answered</p> : null}
      </div>
      {error ? <Notice tone="bad" className="mt-4">{error}</Notice> : null}
    </div>
  );
}
