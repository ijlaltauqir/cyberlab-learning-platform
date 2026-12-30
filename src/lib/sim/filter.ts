import { globMatch } from "./regex";

export type Row = Record<string, string | number>;
type Predicate = (row: Row) => boolean;
export type FilterResult = { rows: Row[]; error?: string };

const OPERATORS = ["==", "!=", ">=", "<=", "=", ":", ">", "<"] as const;

type Tok = { t: "word" | "string" | "op" | "(" | ")"; v: string };

function tokenize(input: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) i++;
    else if (ch === "(" || ch === ")") {
      out.push({ t: ch, v: ch });
      i++;
    } else if (ch === '"') {
      const end = input.indexOf('"', i + 1);
      if (end < 0) throw new Error('A quoted value is missing its closing "');
      out.push({ t: "string", v: input.slice(i + 1, end) });
      i = end + 1;
    } else if (input.startsWith("&&", i) || input.startsWith("||", i)) {
      out.push({ t: "word", v: input.startsWith("&&", i) ? "and" : "or" });
      i += 2;
    } else {
      const op = OPERATORS.find((o) => input.startsWith(o, i));
      if (op) {
        out.push({ t: "op", v: op });
        i += op.length;
      } else if (ch === "!") {
        out.push({ t: "word", v: "not" });
        i++;
      } else {
        let word = "";
        while (i < input.length && !/[\s()"=!<>&|]/.test(input[i]!)) {
          // A colon separates field and value once; later ones belong to values such as times.
          if (input[i] === ":" && out.at(-1)?.t !== "op") break;
          word += input[i++];
        }
        if (!word) throw new Error(`Unexpected character ${ch}`);
        out.push({ t: "word", v: word });
      }
    }
  }
  return out;
}

export type FilterSchema = { columns: string[]; aliases?: Record<string, string[]> };

/** Compiles expressions such as `ip.src == 10.0.0.5 and dns` or `user=amir* NOT status=200`. */
export function compileFilter(input: string, schema: FilterSchema): Predicate {
  const tokens = tokenize(input.slice(0, 300));
  let pos = 0;
  let depth = 0;
  const isWord = (v: string) => tokens[pos]?.t === "word" && tokens[pos]!.v.toLowerCase() === v;

  const fields = (name: string): string[] | null => {
    const key = name.toLowerCase();
    const alias = schema.aliases && Object.hasOwn(schema.aliases, key) ? schema.aliases[key] : undefined;
    const column = schema.columns.find((c) => c.toLowerCase() === key);
    return alias ?? (column ? [column] : null);
  };

  const or = (): Predicate => {
    let left = and();
    while (isWord("or")) {
      pos++;
      const [a, b] = [left, and()];
      left = (r) => a(r) || b(r);
    }
    return left;
  };
  const and = (): Predicate => {
    let left = not();
    for (;;) {
      if (isWord("and")) pos++;
      else if (pos >= tokens.length || tokens[pos]!.t === ")" || isWord("or")) return left;
      const [a, b] = [left, not()];
      left = (r) => a(r) && b(r);
    }
  };
  const not = (): Predicate => {
    if (++depth > 60) throw new Error("The filter is nested too deeply");
    try {
      if (isWord("not")) {
        pos++;
        const inner = not();
        return (r) => !inner(r);
      }
      return primary();
    } finally {
      depth--;
    }
  };
  const primary = (): Predicate => {
    const tok = tokens[pos++];
    if (!tok) throw new Error("The filter ends too early");
    if (tok.t === "(") {
      const inner = or();
      if (tokens[pos++]?.t !== ")") throw new Error("A ( is missing its closing )");
      return inner;
    }
    if (tok.t === "op" || tok.t === ")") throw new Error(`Unexpected ${tok.v}`);
    const next = tokens[pos];
    const isContains = next?.t === "word" && next.v.toLowerCase() === "contains";
    if (tok.t === "word" && (next?.t === "op" || isContains)) {
      pos++;
      const value = tokens[pos++];
      if (!value || (value.t !== "word" && value.t !== "string")) throw new Error(`${tok.v} needs a value to compare with`);
      const cols = fields(tok.v);
      if (!cols) throw new Error(`Unknown field "${tok.v}". Fields: ${[...schema.columns, ...Object.keys(schema.aliases ?? {})].join(", ")}`);
      const wanted = value.v.toLowerCase();
      const op = isContains ? "contains" : next!.v;
      const compare = (cell: string | number): boolean => {
        const text = String(cell).toLowerCase();
        if (op === "contains") return text.includes(wanted);
        if (op === "==" || op === "=" || op === ":" || op === "!=") return wanted.includes("*") ? globMatch(wanted, text) : text === wanted;
        const [a, b] = [Number(cell), Number(value.v)];
        const numeric = !Number.isNaN(a) && !Number.isNaN(b);
        const [x, y] = numeric ? [a, b] : [text, wanted];
        return op === ">" ? x > y : op === "<" ? x < y : op === ">=" ? x >= y : x <= y;
      };
      const any: Predicate = (r) => cols.some((c) => r[c] !== undefined && r[c] !== "" && compare(r[c]!));
      return op === "!=" ? (r) => !any(r) : any;
    }
    const word = tok.v.toLowerCase();
    const cols = tok.t === "word" ? fields(tok.v) : null;
    if (cols) return (r) => cols.some((c) => r[c] !== undefined && r[c] !== "");
    // A bare protocol name works as in Wireshark; anything else is a free-text search.
    if (tok.t === "word" && schema.columns.includes("protocol")) {
      return (r) => String(r.protocol).toLowerCase() === word;
    }
    return (r) => Object.values(r).some((v) => String(v).toLowerCase().includes(word));
  };

  if (!tokens.length) return () => true;
  const predicate = or();
  if (pos < tokens.length) throw new Error(`Unexpected ${tokens[pos]!.v}`);
  return predicate;
}

export function runFilter(rows: Row[], input: string, schema: FilterSchema): FilterResult {
  try {
    return { rows: rows.filter(compileFilter(input, schema)) };
  } catch (error) {
    return { rows: [], error: error instanceof Error ? error.message : "The filter could not be read" };
  }
}
