import type { Row } from "./filter";
import type { ShellConfig } from "./shell";
import type { Scenario } from "./web";

export type Level = "beginner" | "intermediate" | "advanced" | "expert";

export type Workspace =
  | { type: "terminal"; title: string; shell: ShellConfig }
  | {
      type: "dataset"; title: string; columns: { key: string; label: string; wide?: boolean }[]; rows: Row[];
      aliases?: Record<string, string[]>; placeholder: string; examples: string[];
    }
  | { type: "web"; title: string; scenario: Scenario; start: { method: "GET" | "POST"; path: string; body?: string } }
  | { type: "documents"; title: string; documents: { name: string; body: string }[] };

type TaskBase = { id: string; prompt: string; hint: string; explanation: string };

/** What the browser receives. Answers, checks, hints and explanations stay on the server. */
export type PublicTask = { id: string; prompt: string; hint?: string; explanation?: string } & (
  | { kind: "answer"; placeholder?: string }
  | { kind: "choice"; options: string[] }
  | { kind: "order"; lines: string[] }
  | { kind: "goal"; via: "terminal" | "web" }
);

export type LabTask = TaskBase &
  (
    | { kind: "answer"; accept: string[]; placeholder?: string }
    /** The first option is the correct one; learners see them in a shuffled order. */
    | { kind: "choice"; options: [string, ...string[]] }
    /** Listed in the correct order. */
    | { kind: "order"; lines: string[] }
    | { kind: "goal"; via: "terminal"; check: (shell: import("./shell").Shell) => boolean }
    | { kind: "goal"; via: "web"; flag: string }
  );

export type LabMeta = {
  slug: string; title: string; summary: string; level: Level; minutes: number; category: string;
  /** Slug of the module this lab counts towards. Null marks an optional challenge. */
  module: string | null;
  /** For challenges: a module to complete first. */
  after?: string;
};

export type Lab = LabMeta & { brief: string; workspaces: Workspace[]; tasks: LabTask[]; debrief: string };

export type PublicLab = LabMeta & { brief: string; workspaces: Workspace[]; tasks: PublicTask[] };

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Stable shuffle: the same key always gives the same order. */
export function shuffle<T>(items: T[], key: string): T[] {
  return items.map((item, i) => [hash(`${key}:${i}`), item] as const).sort(([a], [b]) => a - b).map(([, item]) => item);
}

export function publicTask(task: LabTask, reveal: { hint: boolean; explanation: boolean }): PublicTask {
  const base = {
    id: task.id, prompt: task.prompt,
    ...(reveal.hint ? { hint: task.hint } : {}),
    ...(reveal.explanation ? { explanation: task.explanation } : {}),
  };
  switch (task.kind) {
    case "answer":
      return { ...base, kind: "answer", placeholder: task.placeholder };
    case "choice":
      return { ...base, kind: "choice", options: shuffle(task.options, task.id + task.prompt) };
    case "order": {
      let lines = shuffle(task.lines, task.id);
      if (lines.every((l, i) => l === task.lines[i])) lines = [...lines.slice(1), lines[0]!];
      return { ...base, kind: "order", lines };
    }
    case "goal":
      return { ...base, kind: "goal", via: task.via };
  }
}
