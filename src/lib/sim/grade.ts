import type { Lab, LabTask } from "./lab";
import { LIMITS, Shell } from "./shell";
import { replay, type WebRequest } from "./web";

export type Submission = { answer?: string; order?: string[]; transcript?: string[]; requests?: WebRequest[] };

export const normalize = (text: string) =>
  text.toLowerCase().replace(/\s+/g, " ").replace(/^[\s"'`]+|[\s"'`.;]+$/g, "");

/**
 * Decides whether a submission solves a task. For terminal and web goals the browser sends only
 * what the learner typed; the server replays it in the same simulator and inspects the result.
 */
export function gradeTask(lab: Lab, task: LabTask, submission: Submission): boolean {
  switch (task.kind) {
    case "answer": {
      const given = normalize(submission.answer ?? "");
      return given !== "" && task.accept.some((a) => normalize(a) === given);
    }
    case "choice":
      return submission.answer === task.options[0];
    case "order":
      return submission.order?.length === task.lines.length && task.lines.every((l, i) => l === submission.order![i]);
    case "goal": {
      if (task.via === "web") {
        const ws = lab.workspaces.find((w) => w.type === "web");
        return ws ? replay(ws.scenario, (submission.requests ?? []).slice(-60)).has(task.flag) : false;
      }
      const ws = lab.workspaces.find((w) => w.type === "terminal");
      const transcript = submission.transcript ?? [];
      if (!ws || transcript.length > LIMITS.transcript) return false;
      const shell = new Shell(ws.shell);
      for (const line of transcript) shell.run(line);
      return task.check(shell);
    }
  }
}
