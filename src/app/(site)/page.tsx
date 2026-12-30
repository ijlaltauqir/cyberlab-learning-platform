import { labs } from "@content/labs";
import { sandboxes } from "@content/sandbox";
import { CurriculumMap } from "@/components/map";
import { Terminal } from "@/components/lab/terminal";
import { LinkButton } from "@/components/ui";
import { getModuleStates } from "@/lib/services/curriculum";

export default async function Landing() {
  // An empty viewer id has no progress and no permissions, so this is the public view of the map.
  const modules = await getModuleStates({ id: "", role: "student" });
  const lessons = modules.reduce((n, m) => n + m.lessons.length, 0);
  const machine = sandboxes[0]!;

  return (
    <>
      <section className="mx-auto grid max-w-7xl gap-10 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[5fr_6fr] lg:items-center lg:gap-14 lg:pt-14">
        <div>
          <h1 className="text-[2.4rem] font-extrabold leading-[1.08] tracking-tight sm:text-[3.4rem]">A security lab you can break as often as you like</h1>
          <p className="mt-5 max-w-xl text-lg text-soft">Learn cybersecurity from the first command to security engineering. Read a short lesson, then prove it: repair a server, trace an intruder, close a hole in a web app.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <LinkButton look="primary" href="/register" className="px-6">Create a free account</LinkButton>
            <LinkButton href="#map">See the curriculum</LinkButton>
          </div>
        </div>
        <div>
          <Terminal config={machine.shell} demo={["grep Failed /var/log/auth.log", "ss -tulpn"]} intro="This is a working simulator. Type a command, or start with help." className="h-[25rem] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]" />
          <p className="mt-3 text-sm text-muted">It runs entirely in your browser, on an imaginary machine. There is no real shell behind it.</p>
        </div>
      </section>

      <section id="map" className="border-y border-line bg-panel/60 py-14">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className="text-3xl">{modules.length} modules, and what each one needs first</h2>
          <p className="mb-9 mt-3 max-w-2xl text-soft">Links show prerequisites. You open a module by finishing the ones before it, assessment included. In all: {lessons} lessons and {labs.length} labs.</p>
          <CurriculumMap linked={false} nodes={modules.map((m) => ({ slug: m.slug, title: m.title, level: m.level, requires: m.requires.map((r) => r.slug), completed: false, unlocked: true, percent: 0 }))} />
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-x-16 gap-y-12 px-5 py-16 sm:px-8 md:grid-cols-2">
        <div>
          <h2 className="text-2xl">What you do here</h2>
          <dl className="mt-5 space-y-5">
            {[
              ["Work a case", "Search Windows events, packet captures and cloud logs. Find what happened, then choose what to do about it."],
              ["Repair the system", "Fix permissions, remove an intruder's back doors, stop a rogue service. Your commands are checked by their result, not by their wording."],
              ["Attack, then fix", "Bypass a login or read someone else's invoice in a toy application, then compare the vulnerable code with the repaired version."],
            ].map(([t, d]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-1 text-soft">{d}</dd></div>)}
          </dl>
        </div>
        <div>
          <h2 className="text-2xl">What it does not claim</h2>
          <dl className="mt-5 space-y-5">
            {[
              ["Labs are simulations", "They teach method and vocabulary. A real network is larger, messier and has consequences."],
              ["Certificates are records", "They show that you finished a module here. They are not an accredited qualification."],
              ["Practice stays inside", "No lab touches a real target. Test other systems only with written permission."],
            ].map(([t, d]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-1 text-soft">{d}</dd></div>)}
          </dl>
        </div>
      </section>
    </>
  );
}
