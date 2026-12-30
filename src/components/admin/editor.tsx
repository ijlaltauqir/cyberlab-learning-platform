"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { api, messageOf } from "@/lib/client-api";
import { Markdown } from "@/components/markdown";
import { Button, cx, Field, LinkButton, Notice } from "@/components/ui";

type Kind = "courses" | "modules" | "lessons" | "quizzes";
const slugify = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
const lines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);

function Shell({ kind, id, noun, canDelete, deleteNote, build, children }: { kind: Kind; id: number | null; noun: string; canDelete: boolean; deleteNote: string; build: () => unknown; children: ReactNode }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await work();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const save = () => act(async () => {
    const r = await api<{ id: number }>(`/admin/${kind}${id === null ? "" : `/${id}`}`, { method: id === null ? "POST" : "PUT", body: build() });
    if (id === null) router.replace(`/admin/content/${kind}/${r.id}`);
    else setSaved(true);
    router.refresh();
  });
  const destroy = () => act(async () => {
    await api(`/admin/${kind}/${id}`, { method: "DELETE" });
    router.replace("/admin/content");
    router.refresh();
  });
  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {children}
      {error ? <Notice tone="bad">{error}</Notice> : saved ? <Notice tone="good">Saved.</Notice> : null}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <Button type="submit" look="primary" disabled={busy}>{id === null ? `Create ${noun}` : "Save changes"}</Button>
        <LinkButton look="quiet" href="/admin/content">Back to content</LinkButton>
        {id !== null && canDelete ? <Button look="danger" className="ml-auto" onClick={() => dialog.current?.showModal()}>Delete {noun}</Button> : null}
      </div>
      <dialog ref={dialog} aria-labelledby="del" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-panel border border-edge bg-panel p-6 text-ink">
        <h2 id="del" className="text-xl">Delete this {noun}?</h2>
        <p className="mt-2 text-soft">{deleteNote} This cannot be undone. To hide it instead, turn off Published.</p>
        <div className="mt-5 flex gap-2"><Button look="danger" disabled={busy} onClick={() => { dialog.current?.close(); destroy(); }}>Delete {noun}</Button><Button look="quiet" onClick={() => dialog.current?.close()}>Cancel</Button></div>
      </dialog>
    </form>
  );
}

function Text({ id, label, value, set, hint, ...rest }: { id: string; label: string; value: string; set: (v: string) => void; hint?: string; maxLength?: number; required?: boolean; className?: string }) {
  return <Field id={id} label={label} hint={hint}><input id={id} className={cx("field", rest.className)} value={value} onChange={(e) => set(e.target.value)} maxLength={rest.maxLength ?? 160} required={rest.required ?? true} /></Field>;
}
function Area({ id, label, value, set, hint, rows = 3, max, mono }: { id: string; label: string; value: string; set: (v: string) => void; hint?: string; rows?: number; max?: number; mono?: boolean }) {
  return <Field id={id} label={label} hint={hint}><textarea id={id} className={cx("field", mono && "font-mono text-sm")} rows={rows} value={value} onChange={(e) => set(e.target.value)} maxLength={max} /></Field>;
}
function Num({ id, label, value, set, min, max, hint }: { id: string; label: string; value: number; set: (v: number) => void; min: number; max: number; hint?: string }) {
  return <Field id={id} label={label} hint={hint}><input id={id} type="number" className="field" value={Number.isNaN(value) ? "" : value} onChange={(e) => set(e.target.valueAsNumber)} min={min} max={max} required /></Field>;
}
function Published({ value, set }: { value: boolean; set: (v: boolean) => void }) {
  return <label className="flex min-h-10 items-center gap-2.5"><input type="checkbox" className="size-4 accent-accent" checked={value} onChange={(e) => set(e.target.checked)} />Published, visible to learners</label>;
}

function useDraft<T extends object>(initial: T) {
  const [v, setV] = useState(initial);
  const set = <K extends keyof T>(key: K) => (value: T[K]) => setV((old) => ({ ...old, [key]: value }));
  return [v, set] as const;
}

export type CourseDraft = { slug: string; title: string; category: string; summary: string; position: number; published: boolean };
export function CourseEditor({ id, initial, canDelete }: { id: number | null; initial: CourseDraft; canDelete: boolean }) {
  const [v, set] = useDraft(initial);
  return (
    <Shell kind="courses" id={id} noun="course" canDelete={canDelete} deleteNote="All its modules, lessons and quizzes, and every learner's progress in them, will be removed." build={() => ({ ...v, slug: v.slug || slugify(v.title) })}>
      <Text id="title" label="Title" value={v.title} set={set("title")} maxLength={120} />
      <div className="grid gap-6 sm:grid-cols-2"><Text id="slug" label="Address (slug)" value={v.slug} set={set("slug")} required={false} hint="Leave empty to create it from the title." /><Text id="category" label="Category" value={v.category} set={set("category")} maxLength={60} /></div>
      <Area id="summary" label="Summary" value={v.summary} set={set("summary")} max={400} />
      <div className="grid gap-6 sm:grid-cols-2"><Num id="position" label="Position" value={v.position} set={set("position")} min={0} max={999} hint="Lower numbers come first." /></div>
      <Published value={v.published} set={set("published")} />
    </Shell>
  );
}

export type ModuleDraft = { courseId: number; slug: string; title: string; summary: string; overview: string; level: string; minutes: number; objectives: string[]; position: number; published: boolean; requires: number[] };
export function ModuleEditor({ id, initial, courses, modules, canDelete }: { id: number | null; initial: ModuleDraft; courses: { id: number; title: string }[]; modules: { id: number; title: string }[]; canDelete: boolean }) {
  const [v, set] = useDraft(initial);
  const [goals, setGoals] = useState(initial.objectives.join("\n"));
  return (
    <Shell kind="modules" id={id} noun="module" canDelete={canDelete} deleteNote="Its lessons and quizzes, and every learner's progress in them, will be removed." build={() => ({ ...v, slug: v.slug || slugify(v.title), objectives: lines(goals) })}>
      <Text id="title" label="Title" value={v.title} set={set("title")} maxLength={120} />
      <div className="grid gap-6 sm:grid-cols-2">
        <Text id="slug" label="Address (slug)" value={v.slug} set={set("slug")} required={false} hint={id === null ? "Leave empty to create it from the title." : "Labs are linked to a module by this address. Changing it unlinks them."} />
        <Field id="course" label="Course"><select id="course" className="field" value={v.courseId} onChange={(e) => set("courseId")(Number(e.target.value))}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
        <Field id="level" label="Level"><select id="level" className="field" value={v.level} onChange={(e) => set("level")(e.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="expert">Expert</option></select></Field>
        <Num id="minutes" label="Estimated minutes" value={v.minutes} set={set("minutes")} min={1} max={600} />
        <Num id="position" label="Position" value={v.position} set={set("position")} min={0} max={999} />
      </div>
      <Area id="summary" label="Summary" value={v.summary} set={set("summary")} max={400} />
      <Area id="goals" label="Learning objectives" value={goals} set={setGoals} rows={5} hint="One per line." />
      <Area id="overview" label="Overview" value={v.overview} set={set("overview")} rows={7} mono max={20000} hint="Markdown." />
      <fieldset><legend className="mb-2 text-sm font-semibold">Prerequisites</legend><div className="grid gap-x-6 sm:grid-cols-2">{modules.filter((m) => m.id !== id).map((m) => <label key={m.id} className="flex min-h-9 items-center gap-2.5"><input type="checkbox" className="size-4 accent-accent" checked={v.requires.includes(m.id)} onChange={(e) => set("requires")(e.target.checked ? [...v.requires, m.id] : v.requires.filter((x) => x !== m.id))} />{m.title}</label>)}</div></fieldset>
      <Published value={v.published} set={set("published")} />
    </Shell>
  );
}

export type LessonDraft = { moduleId: number; slug: string; title: string; objectives: string[]; body: string; minutes: number; position: number; published: boolean };
export function LessonEditor({ id, initial, modules, canDelete }: { id: number | null; initial: LessonDraft; modules: { id: number; title: string }[]; canDelete: boolean }) {
  const [v, set] = useDraft(initial);
  const [goals, setGoals] = useState(initial.objectives.join("\n"));
  const [preview, setPreview] = useState(false);
  return (
    <Shell kind="lessons" id={id} noun="lesson" canDelete={canDelete} deleteNote="Its knowledge check and every learner's progress in it will be removed." build={() => ({ ...v, slug: v.slug || slugify(v.title), objectives: lines(goals) })}>
      <Text id="title" label="Title" value={v.title} set={set("title")} />
      <div className="grid gap-6 sm:grid-cols-2">
        <Text id="slug" label="Address (slug)" value={v.slug} set={set("slug")} required={false} hint="Leave empty to create it from the title." />
        <Field id="module" label="Module"><select id="module" className="field" value={v.moduleId} onChange={(e) => set("moduleId")(Number(e.target.value))}>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>
        <Num id="minutes" label="Reading time in minutes" value={v.minutes} set={set("minutes")} min={1} max={600} /><Num id="position" label="Position" value={v.position} set={set("position")} min={0} max={999} />
      </div>
      <Area id="goals" label="After this lesson the learner can" value={goals} set={setGoals} rows={4} hint="One per line." />
      <div>
        <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold" id="body-label">Lesson text</p><Button look="quiet" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</Button></div>
        {preview ? <div className="rounded-panel border border-line bg-panel p-6"><Markdown>{v.body}</Markdown></div> : <textarea aria-labelledby="body-label" className="field font-mono text-sm" rows={24} value={v.body} onChange={(e) => set("body")(e.target.value)} maxLength={100000} spellCheck />}
        <p className="mt-1.5 text-sm text-muted">Markdown with tables and code blocks. HTML is shown as text, never rendered.</p>
      </div>
      <Published value={v.published} set={set("published")} />
    </Shell>
  );
}

export type QuestionDraft = { prompt: string; options: { id: string; text: string }[]; correct: string[]; explanation: string };
export type QuizDraft = { moduleId: number; lessonId: number | null; kind: "check" | "final"; title: string; passPercent: number; questions: QuestionDraft[] };
const blank = (): QuestionDraft => ({ prompt: "", options: ["a", "b", "c", "d"].map((id) => ({ id, text: "" })), correct: ["a"], explanation: "" });

export function QuizEditor({ id, initial, canDelete }: { id: number | null; initial: QuizDraft; canDelete: boolean }) {
  const [v, set] = useDraft(initial.questions.length ? initial : { ...initial, questions: [blank()] });
  const change = (i: number, patch: Partial<QuestionDraft>) => set("questions")(v.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  return (
    <Shell kind="quizzes" id={id} noun="quiz" canDelete={canDelete} deleteNote="Its questions and all recorded attempts will be removed." build={() => ({ ...v, questions: v.questions.map((q) => { const options = q.options.filter((o) => o.text.trim()); return { ...q, options, correct: q.correct.filter((c) => options.some((o) => o.id === c)) }; }) })}>
      <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_10rem]"><Text id="title" label="Title" value={v.title} set={set("title")} maxLength={200} /><Num id="pass" label="Pass mark in %" value={v.passPercent} set={set("passPercent")} min={1} max={100} /></div>
      <ol className="space-y-8">
        {v.questions.map((q, i) => (
          <li key={i} className="space-y-4 border-t border-edge pt-6">
            <div className="flex items-center justify-between"><h2 className="text-lg">Question {i + 1}</h2><Button look="quiet" disabled={v.questions.length === 1} onClick={() => set("questions")(v.questions.filter((_, k) => k !== i))}>Remove question</Button></div>
            <Area id={`q${i}`} label="Question" value={q.prompt} set={(prompt) => change(i, { prompt })} rows={2} max={1000} />
            <fieldset><legend className="mb-2 text-sm font-semibold">Options. Tick every correct one, leave unused ones empty.</legend>
              <div className="space-y-2">{q.options.map((o, k) => <div key={o.id} className="flex items-center gap-3"><input type="checkbox" aria-label={`Option ${k + 1} is correct`} className="size-4 accent-accent" checked={q.correct.includes(o.id)} onChange={(e) => change(i, { correct: e.target.checked ? [...q.correct, o.id] : q.correct.filter((c) => c !== o.id) })} /><input aria-label={`Option ${k + 1}`} className="field" value={o.text} onChange={(e) => change(i, { options: q.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} maxLength={500} /></div>)}</div>
            </fieldset>
            <Area id={`e${i}`} label="Explanation" value={q.explanation} set={(explanation) => change(i, { explanation })} rows={2} max={2000} />
          </li>
        ))}
      </ol>
      <Button onClick={() => set("questions")([...v.questions, blank()])}>Add question</Button>
    </Shell>
  );
}
