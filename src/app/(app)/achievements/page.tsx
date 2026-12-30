import { Calendar, CalendarCheck, CircleCheck, Compass, EyeOff, Map as MapIcon, Network, Radio, Route, Shield, SquareTerminal, Target, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { cx, dateText, Meter, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { achievements } from "@/lib/services/achievements";
import { getModuleStates } from "@/lib/services/curriculum";
import { getEarned, getStats } from "@/lib/services/progress";

export const metadata: Metadata = { title: "Achievements" };
const ICONS: Record<string, LucideIcon> = { radio: Radio, terminal: SquareTerminal, "circle-check": CircleCheck, "eye-off": EyeOff, target: Target, calendar: Calendar, "calendar-check": CalendarCheck, compass: Compass, map: MapIcon, shield: Shield, route: Route, network: Network };

export default async function Achievements() {
  const user = await requireUser();
  const [stats, earned] = await Promise.all([getStats(user.id, await getModuleStates(user)), getEarned(user.id)]);
  return (
    <>
      <PageHead title="Achievements">{earned.length} of {achievements.length} earned. Each one marks finished work, never time spent or pages opened.</PageHead>
      <ul className="grid gap-x-12 md:grid-cols-2">
        {achievements.map((a) => {
          const got = earned.find((e) => e.achievement === a.id);
          const [have, need] = a.progress(stats);
          const Icon = ICONS[a.icon] ?? CircleCheck;
          return (
            <li key={a.id} className="flex gap-4 border-b border-line py-5">
              <span aria-hidden className={cx("flex size-11 shrink-0 items-center justify-center rounded-full border", got ? "border-accent bg-accent-deep text-accent" : "border-line text-edge")}><Icon className="size-5" /></span>
              <div className="min-w-0 flex-1"><h2 className={cx("text-base", !got && "text-soft")}>{a.title}</h2><p className="text-[0.95rem] text-muted">{a.description}</p>{got ? <p className="mt-1 text-sm text-accent">Earned {dateText(got.earnedAt)}</p> : need > 1 ? <div className="mt-2 flex items-center gap-3"><Meter className="flex-1" value={(have / need) * 100} label={`${a.title} progress`} /><span className="text-sm tabular-nums text-muted">{have} / {need}</span></div> : null}</div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
