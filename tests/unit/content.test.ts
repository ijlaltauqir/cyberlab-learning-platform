import { describe, expect, it } from "vitest";
import { commandReference } from "@content/commands";
import { sandboxes } from "@content/sandbox";
import { loadModules } from "@/lib/content/sync";
import { parseModule } from "@/lib/content/parse";
import { Shell } from "@/lib/sim/shell";

describe("curriculum files", () => {
  const modules = loadModules();
  it("meet the content requirements", () => {
    expect(modules).toHaveLength(12);
    for (const m of modules) {
      expect(m.objectives.length, m.slug).toBeGreaterThanOrEqual(3);
      for (const l of m.lessons) {
        expect(l.body.split(/\s+/).length, `${m.slug}/${l.slug}`).toBeGreaterThan(200);
        expect(l.check.length, `${m.slug}/${l.slug}`).toBeGreaterThan(0);
      }
    }
  });
  it("does not give answers away by position", () => {
    const all = modules.flatMap((m) => [...m.final, ...m.lessons.flatMap((l) => l.check)]);
    for (const id of ["a", "b", "c", "d"]) {
      const share = all.filter((q) => q.correct.includes(id)).length / all.length;
      expect(share).toBeGreaterThan(0.12);
      expect(share).toBeLessThan(0.4);
    }
  });
  it("reports broken files clearly", () => {
    expect(() => parseModule("no front matter", "x.md")).toThrow("x.md: missing front matter");
    expect(() => parseModule("---\nslug: a\ntitle: A\ncourse: c\nlevel: wizard\nminutes: 1\nsummary: s\n---\n", "x.md")).toThrow("unknown level");
  });
});

describe("command reference", () => {
  for (const entry of commandReference) {
    for (const [example] of entry.examples) {
      it(`${entry.system}: ${example}`, () => {
        const box = sandboxes.find((s) => s.id === entry.system.toLowerCase())!;
        const shell = new Shell(box.shell);
        const { output } = shell.run(example);
        expect(output).not.toMatch(/not found|not recognized|cannot|No such|invalid|denied|usage/i);
        expect(shell.lastCode).toBe(0);
      });
    }
  }
});
