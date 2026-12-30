/**
 * A small regular expression engine that runs in linear time (Thompson NFA simulation).
 * Learner-supplied patterns are replayed on the server when a lab is graded, so JavaScript's
 * backtracking engine would let one pattern such as (a+)+$ stall the process.
 */
type CharTest = (code: number) => boolean;
type Node =
  | { t: "char"; test: CharTest }
  | { t: "start" }
  | { t: "end" }
  | { t: "cat"; items: Node[] }
  | { t: "alt"; items: Node[] }
  | { t: "rep"; item: Node; min: number; max: number };

type Inst =
  | { op: "char"; test: CharTest }
  | { op: "start" }
  | { op: "end" }
  | { op: "split"; a: number; b: number }
  | { op: "jmp"; to: number }
  | { op: "match" };

const MAX_PROGRAM = 4000;

export class PatternError extends Error {}

const isDigit: CharTest = (c) => c >= 48 && c <= 57;
const isWord: CharTest = (c) => isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const isSpace: CharTest = (c) => c === 32 || (c >= 9 && c <= 13);
const CLASSES: Record<string, CharTest> = {
  d: isDigit, D: (c) => !isDigit(c), w: isWord, W: (c) => !isWord(c), s: isSpace, S: (c) => !isSpace(c),
};
const POSIX: Record<string, CharTest> = {
  digit: isDigit,
  alpha: (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122),
  alnum: (c) => isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122),
  space: isSpace,
  upper: (c) => c >= 65 && c <= 90,
  lower: (c) => c >= 97 && c <= 122,
};

class Parser {
  private i = 0;
  private depth = 0;
  constructor(private src: string, private ignoreCase: boolean) {}

  parse(): Node {
    const node = this.alternation();
    if (this.i < this.src.length) throw new PatternError("Unmatched ) in pattern");
    return node;
  }

  private literal(ch: string): Node {
    const code = ch.charCodeAt(0);
    if (this.ignoreCase) {
      const lo = ch.toLowerCase().charCodeAt(0);
      const up = ch.toUpperCase().charCodeAt(0);
      return { t: "char", test: (c) => c === lo || c === up };
    }
    return { t: "char", test: (c) => c === code };
  }

  private alternation(): Node {
    if (++this.depth > 50) throw new PatternError("Pattern is nested too deeply");
    const items = [this.sequence()];
    while (this.src[this.i] === "|") {
      this.i++;
      items.push(this.sequence());
    }
    this.depth--;
    return items.length === 1 ? items[0]! : { t: "alt", items };
  }

  private sequence(): Node {
    const items: Node[] = [];
    while (this.i < this.src.length && this.src[this.i] !== "|" && this.src[this.i] !== ")") {
      items.push(this.repeat(this.atom()));
    }
    return { t: "cat", items };
  }

  private atom(): Node {
    const ch = this.src[this.i++]!;
    if (ch === "(") {
      if (this.src.startsWith("?:", this.i)) this.i += 2;
      const inner = this.alternation();
      if (this.src[this.i++] !== ")") throw new PatternError("Unmatched ( in pattern");
      return inner;
    }
    if (ch === "[") return this.bracket();
    if (ch === ".") return { t: "char", test: () => true };
    if (ch === "^") return { t: "start" };
    if (ch === "$") return { t: "end" };
    if (ch === "*" || ch === "+" || ch === "?") throw new PatternError(`Nothing to repeat before ${ch}`);
    if (ch === "\\") {
      const next = this.src[this.i++];
      if (next === undefined) throw new PatternError("Trailing backslash");
      const cls = CLASSES[next];
      return cls ? { t: "char", test: cls } : this.literal(next === "t" ? "\t" : next);
    }
    return this.literal(ch);
  }

  private bracket(): Node {
    const negate = this.src[this.i] === "^";
    if (negate) this.i++;
    const tests: CharTest[] = [];
    let first = true;
    for (;;) {
      const ch = this.src[this.i];
      if (ch === undefined) throw new PatternError("Unmatched [ in pattern");
      if (ch === "]" && !first) {
        this.i++;
        break;
      }
      first = false;
      if (ch === "[" && this.src[this.i + 1] === ":") {
        const end = this.src.indexOf(":]", this.i);
        const cls = end > 0 ? POSIX[this.src.slice(this.i + 2, end)] : undefined;
        if (!cls) throw new PatternError("Unknown character class");
        tests.push(cls);
        this.i = end + 2;
        continue;
      }
      let from = ch;
      this.i++;
      if (ch === "\\" && this.src[this.i] !== undefined) {
        from = this.src[this.i++]!;
        const cls = CLASSES[from];
        if (cls) {
          tests.push(cls);
          continue;
        }
      }
      let to = from;
      if (this.src[this.i] === "-" && this.src[this.i + 1] !== undefined && this.src[this.i + 1] !== "]") {
        to = this.src[this.i + 1]!;
        this.i += 2;
      }
      const [a, b] = [from.charCodeAt(0), to.charCodeAt(0)];
      if (a > b) throw new PatternError("Invalid range in pattern");
      const inRange: CharTest = (c) => c >= a && c <= b;
      tests.push(
        this.ignoreCase
          ? (c) => {
              const s = String.fromCharCode(c);
              return inRange(s.toLowerCase().charCodeAt(0)) || inRange(s.toUpperCase().charCodeAt(0));
            }
          : inRange,
      );
    }
    return { t: "char", test: (c) => tests.some((f) => f(c)) !== negate };
  }

  private repeat(item: Node): Node {
    for (;;) {
      const ch = this.src[this.i];
      if (ch === "*") item = { t: "rep", item, min: 0, max: Infinity };
      else if (ch === "+") item = { t: "rep", item, min: 1, max: Infinity };
      else if (ch === "?") item = { t: "rep", item, min: 0, max: 1 };
      else if (ch === "{") {
        const m = /^\{(\d{1,3})(,(\d{0,3}))?\}/.exec(this.src.slice(this.i, this.i + 12));
        if (!m) return item;
        const min = Number(m[1]);
        const max = m[2] === undefined ? min : m[3] ? Number(m[3]) : Infinity;
        if (max < min) throw new PatternError("Invalid repeat count");
        item = { t: "rep", item, min, max };
        this.i += m[0].length;
        continue;
      } else return item;
      this.i++;
    }
  }
}

function compile(node: Node): Inst[] {
  const out: Inst[] = [];
  const push = (inst: Inst) => {
    if (out.length >= MAX_PROGRAM) throw new PatternError("Pattern is too large");
    return out.push(inst) - 1;
  };
  const emit = (n: Node): void => {
    switch (n.t) {
      case "char":
        push({ op: "char", test: n.test });
        return;
      case "start":
      case "end":
        push({ op: n.t });
        return;
      case "cat":
        n.items.forEach(emit);
        return;
      case "alt": {
        const jumps: number[] = [];
        n.items.forEach((item, idx) => {
          if (idx === n.items.length - 1) return emit(item);
          const split = push({ op: "split", a: out.length + 1, b: 0 });
          emit(item);
          jumps.push(push({ op: "jmp", to: 0 }));
          (out[split] as { b: number }).b = out.length;
        });
        for (const j of jumps) (out[j] as { to: number }).to = out.length;
        return;
      }
      case "rep": {
        for (let k = 0; k < n.min; k++) emit(n.item);
        if (n.max === Infinity) {
          const split = push({ op: "split", a: out.length + 1, b: 0 });
          emit(n.item);
          push({ op: "jmp", to: split });
          (out[split] as { b: number }).b = out.length;
        } else {
          const splits: number[] = [];
          for (let k = n.min; k < n.max; k++) {
            splits.push(push({ op: "split", a: out.length + 1, b: 0 }));
            emit(n.item);
          }
          for (const s of splits) (out[s] as { b: number }).b = out.length;
        }
      }
    }
  };
  emit(node);
  push({ op: "match" });
  return out;
}

export class Pattern {
  private program: Inst[];

  constructor(source: string, opts: { ignoreCase?: boolean } = {}) {
    if (source.length > 200) throw new PatternError("Pattern is too long");
    this.program = compile(new Parser(source, opts.ignoreCase ?? false).parse());
  }

  test(text: string): boolean {
    return this.find(text, 0) !== null;
  }

  /** Leftmost-longest match at or after `from`. */
  find(text: string, from: number): { start: number; end: number } | null {
    const prog = this.program;
    // Each thread carries its start; the earliest start reaching an instruction wins.
    let current = new Map<number, number>();
    let best: { start: number; end: number } | null = null;

    const add = (set: Map<number, number>, pc0: number, start: number, pos: number) => {
      const stack = [pc0];
      while (stack.length) {
        const pc = stack.pop()!;
        const seen = set.get(pc);
        if (seen !== undefined && seen <= start) continue;
        set.set(pc, start);
        const inst = prog[pc]!;
        if (inst.op === "jmp") stack.push(inst.to);
        else if (inst.op === "split") stack.push(inst.b, inst.a);
        else if (inst.op === "start" && pos === 0) stack.push(pc + 1);
        else if (inst.op === "end" && pos === text.length) stack.push(pc + 1);
      }
    };

    const matchPc = prog.length - 1;
    for (let pos = from; pos <= text.length; pos++) {
      if (!best) add(current, 0, pos, pos);
      const hit = current.get(matchPc);
      if (hit !== undefined && (!best || hit < best.start || (hit === best.start && pos > best.end))) {
        best = { start: hit, end: pos };
      }
      if (pos === text.length || (best && current.size === 0)) break;
      const code = text.charCodeAt(pos);
      const next = new Map<number, number>();
      for (const [pc, start] of current) {
        if (best && start > best.start) continue;
        const inst = prog[pc]!;
        if (inst.op === "char" && inst.test(code)) add(next, pc + 1, start, pos + 1);
      }
      current = next;
    }
    return best;
  }

  findAll(text: string): string[] {
    const out: string[] = [];
    let pos = 0;
    while (pos <= text.length) {
      const m = this.find(text, pos);
      if (!m) break;
      if (m.end > m.start) out.push(text.slice(m.start, m.end));
      pos = m.end > m.start ? m.end : m.end + 1;
    }
    return out;
  }
}

/** Shell-style matching for * and ?, also linear in practice (single backtrack point). */
export function globMatch(glob: string, text: string): boolean {
  let g = 0, t = 0, star = -1, mark = 0;
  while (t < text.length) {
    if (g < glob.length && (glob[g] === "?" || (glob[g] === text[t] && glob[g] !== "*"))) {
      g++;
      t++;
    } else if (glob[g] === "*") {
      star = g++;
      mark = t;
    } else if (star >= 0) {
      g = star + 1;
      t = ++mark;
    } else return false;
  }
  while (glob[g] === "*") g++;
  return g === glob.length;
}
