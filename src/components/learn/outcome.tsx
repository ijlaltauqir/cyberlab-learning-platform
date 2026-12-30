import type { Outcome } from "@/lib/services/progress";
import { Notice } from "@/components/ui";

/** Says what a piece of finished work changed. Prints nothing when nothing changed. */
export function OutcomeNote({ outcome }: { outcome: Outcome }) {
  const lines = [
    ...(outcome.moduleCompleted ? [`Module complete: ${outcome.moduleCompleted}. Your certificate is on the module page.`] : []),
    ...outcome.achievements.map((a) => `Achievement earned: ${a.title}`),
    ...(outcome.xp > 0 ? [`${outcome.xp} XP added`] : []),
  ];
  return lines.length ? <Notice tone="good"><ul className="space-y-0.5">{lines.map((l) => <li key={l}>{l}</li>)}</ul></Notice> : null;
}
