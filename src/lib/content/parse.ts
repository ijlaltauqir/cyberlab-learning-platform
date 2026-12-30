import { shuffle, type Level } from "@/lib/sim/lab";

export type ParsedQuestion = { prompt: string; options: { id: string; text: string }[]; correct: string[]; explanation: string };
export type ParsedLesson = { slug: string; title: string; minutes: number; objectives: string[]; body: string; check: ParsedQuestion[] };
export type ParsedModule = {
  slug: string; title: string; course: string; level: Level; minutes: number; requires: string[]; summary: string;
  objectives: string[]; overview: string; lessons: ParsedLesson[]; final: ParsedQuestion[];
};

const LEVELS = ["beginner", "intermediate", "advanced", "expert"];

function parseQuestions(text: string, where: string): ParsedQuestion[] {
  return text.split(/^\? /m).slice(1).map((chunk) => {
    const lines = chunk.trim().split("\n");
    const prompt = lines.shift()!.trim();
    const authored: { text: string; right: boolean }[] = [];
    let explanation = "";
    for (const line of lines) {
      if (line.startsWith("+ ") || line.startsWith("- ")) authored.push({ text: line.slice(2).trim(), right: line[0] === "+" });
      else if (line.startsWith("> ")) explanation = line.slice(2).trim();
      else if (line.trim()) throw new Error(`${where}: unexpected line in question "${prompt}": ${line}`);
    }
    if (authored.length < 2 || !authored.some((o) => o.right) || !explanation) {
      throw new Error(`${where}: question "${prompt}" needs two options, a correct one and an explanation`);
    }
    // Authors write the right answer first, so the order has to change before anyone sees it.
    const options = shuffle(authored, prompt).map((o, i) => ({ id: "abcdefgh"[i]!, text: o.text, right: o.right }));
    return {
      prompt, explanation,
      options: options.map(({ id, text }) => ({ id, text })),
      correct: options.filter((o) => o.right).map((o) => o.id),
    };
  });
}

/** Reads one module file. The format is described in docs/CONTENT.md. */
export function parseModule(source: string, file: string): ParsedModule {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.replaceAll("\r\n", "\n"));
  if (!match) throw new Error(`${file}: missing front matter`);
  const [, front = "", rest = ""] = match;
  const meta: Record<string, string> = {};
  const objectives: string[] = [];
  for (const line of front.split("\n")) {
    if (line.startsWith("- ")) objectives.push(line.slice(2).trim());
    else {
      const i = line.indexOf(":");
      if (i > 0) meta[line.slice(0, i)] = line.slice(i + 1).trim();
    }
  }
  const need = (key: string) => {
    if (!meta[key]) throw new Error(`${file}: "${key}" is missing`);
    return meta[key];
  };
  const level = need("level");
  if (!LEVELS.includes(level)) throw new Error(`${file}: unknown level ${level}`);

  const [overview = "", ...sections] = rest.split(/^=== /m);
  const lessons: ParsedLesson[] = [];
  let final: ParsedQuestion[] = [];
  for (const section of sections) {
    const newline = section.indexOf("\n");
    const heading = section.slice(0, newline);
    const content = section.slice(newline + 1);
    if (heading.trim() === "final") {
      final = parseQuestions(content, `${file} final`);
      continue;
    }
    const m = /^lesson ([a-z0-9-]+) \| (.+) \| (\d+)$/.exec(heading.trim());
    if (!m) throw new Error(`${file}: cannot read heading "${heading}"`);
    const [body = "", check = ""] = content.split(/^--- check$/m);
    const goals = /^goals: (.+)\n/.exec(body);
    if (!goals) throw new Error(`${file}: lesson ${m[1]} has no goals`);
    lessons.push({
      slug: m[1]!, title: m[2]!, minutes: Number(m[3]), objectives: goals[1]!.split(";").map((g) => g.trim()),
      body: body.slice(goals[0].length).trim(), check: parseQuestions(check, `${file} ${m[1]}`),
    });
  }
  return {
    slug: need("slug"), title: need("title"), course: need("course"), level: level as Level, minutes: Number(need("minutes")),
    requires: (meta.requires ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    summary: need("summary"), objectives, overview: overview.trim(), lessons, final,
  };
}
