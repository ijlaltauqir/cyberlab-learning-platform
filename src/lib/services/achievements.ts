export type LearnerStats = {
  xp: number; lessons: number; labs: number; challenges: number; cleanLabs: number; modules: number; totalModules: number; perfectFinals: number;
  currentStreak: number; longestStreak: number; paths: number; activeDays: number; minutes: number; tasks: number;
};

type Achievement = { id: string; title: string; description: string; icon: string; progress: (s: LearnerStats) => [number, number] };

/** Every achievement measures finished work. None can be earned by opening pages. */
export const achievements: Achievement[] = [
  { id: "first-lesson", title: "First signal", description: "Complete a lesson", icon: "radio", progress: (s) => [s.lessons, 1] },
  { id: "first-lab", title: "Hands on", description: "Complete a lab", icon: "terminal", progress: (s) => [s.labs + s.challenges, 1] },
  { id: "first-module", title: "Closed loop", description: "Complete a module, assessment included", icon: "circle-check", progress: (s) => [s.modules, 1] },
  { id: "clean-lab", title: "Unassisted", description: "Finish a lab without revealing a hint", icon: "eye-off", progress: (s) => [s.cleanLabs, 1] },
  { id: "perfect-final", title: "Full marks", description: "Score 100% in a final assessment", icon: "target", progress: (s) => [s.perfectFinals, 1] },
  { id: "streak-3", title: "Three in a row", description: "Learn on 3 days in a row", icon: "calendar", progress: (s) => [s.longestStreak, 3] },
  { id: "streak-14", title: "Fortnight", description: "Learn on 14 days in a row", icon: "calendar-check", progress: (s) => [s.longestStreak, 14] },
  { id: "challenges-3", title: "Off the path", description: "Solve 3 optional challenges", icon: "compass", progress: (s) => [s.challenges, 3] },
  { id: "modules-6", title: "Halfway across", description: "Complete 6 modules", icon: "map", progress: (s) => [s.modules, 6] },
  { id: "clean-labs-10", title: "Steady hands", description: "Finish 10 labs without a hint", icon: "shield", progress: (s) => [s.cleanLabs, 10] },
  { id: "path", title: "End of a path", description: "Complete every module in a learning path", icon: "route", progress: (s) => [s.paths, 1] },
  { id: "all-modules", title: "The whole map", description: "Complete every module", icon: "network", progress: (s) => [s.modules, Math.max(s.totalModules, 1)] },
];

export const earned = (s: LearnerStats) => achievements.filter((a) => { const [have, need] = a.progress(s); return have >= need; }).map((a) => a.id);

const DAY = 86_400_000;
export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

/** Days are UTC calendar days. A streak survives until a full day has been missed. */
export function streaks(days: string[], today = utcDay()): { current: number; longest: number } {
  const numbers = [...new Set(days)].map((d) => Date.parse(d) / DAY).sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let previous = NaN;
  for (const n of numbers) {
    run = n === previous + 1 ? run + 1 : 1;
    previous = n;
    longest = Math.max(longest, run);
  }
  const gap = Date.parse(today) / DAY - previous;
  return { current: gap === 0 || gap === 1 ? run : 0, longest };
}
