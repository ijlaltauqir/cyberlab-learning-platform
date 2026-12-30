import { FsError, VirtualFs, type FsSpec, type Node } from "./fs";
import { globMatch, PatternError } from "./regex";
import { linuxCommands } from "./linux";
import { windowsCommands } from "./windows";

export type Process = {
  pid: number; ppid?: number; user: string; cpu?: string; mem?: string; name: string; command: string; service?: string;
};
export type Service = { name: string; description: string; active: boolean; enabled?: boolean; log?: string[] };
export type Socket = { proto: "tcp" | "udp"; local: string; remote?: string; state: string; pid?: number };
export type NetHost = {
  ip: string; name?: string; up?: boolean; ports?: { port: number; service: string; version?: string }[]; filtered?: boolean;
};

export type ShellConfig = {
  os?: "linux" | "windows";
  user: string;
  groups?: string[];
  host: string;
  home?: string;
  cwd?: string;
  sudo?: boolean;
  fs: FsSpec;
  processes?: Process[];
  services?: Service[];
  sockets?: Socket[];
  dns?: Record<string, { type: string; value: string }[]>;
  network?: NetHost[];
  users?: { name: string; groups: string[]; note?: string; lastLogon?: string }[];
  ip?: { address: string; prefix: number; gateway: string; dns: string; mac?: string };
};

export type Result = { out: string; err?: string; code: number };
export type Invocation = { args: string[]; stdin: string; shell: Shell; asRoot: boolean; name: string };
export type Command = { summary: string; usage: string; run: (i: Invocation) => Result };

export const LIMITS = { line: 500, output: 20_000, transcript: 200 };

export const ok = (out = ""): Result => ({ out, code: 0 });
export const fail = (err: string, code = 1): Result => ({ out: "", err, code });

type Token = { text: string; quoted: boolean; op?: boolean };

/**
 * A command interpreter over an in-memory filesystem. It never calls the host: commands are plain
 * functions in `linux.ts` and `windows.ts`, and a name that is not in those tables does nothing.
 * It is deterministic, so the server can replay a transcript to check a learner's work.
 */
export class Shell {
  readonly os: "linux" | "windows";
  readonly home: string;
  readonly fs: VirtualFs;
  readonly commands: Record<string, Command>;
  cwd: string;
  user: string;
  processes: Process[];
  services: Service[];
  history: string[] = [];
  lastCode = 0;

  constructor(readonly config: ShellConfig) {
    this.os = config.os ?? "linux";
    this.home = config.home ?? (this.os === "windows" ? `/Users/${config.user}` : config.user === "root" ? "/root" : `/home/${config.user}`);
    const base: FsSpec = this.os === "windows" ? {} : { "/tmp": { dir: true, mode: 0o1777 } };
    this.fs = new VirtualFs({ ...base, [this.home]: { dir: true }, ...config.fs }, { owner: config.user, home: this.home });
    this.commands = this.os === "windows" ? windowsCommands : linuxCommands;
    this.cwd = config.cwd ?? this.home;
    this.user = config.user;
    this.processes = (config.processes ?? []).map((p) => ({ ...p }));
    this.services = (config.services ?? []).map((s) => ({ ...s }));
  }

  get prompt(): string {
    if (this.os === "windows") return `${this.display(this.cwd)}>`;
    const dir = this.cwd === this.home ? "~" : this.cwd.startsWith(`${this.home}/`) ? `~${this.cwd.slice(this.home.length)}` : this.cwd;
    return `${this.user}@${this.config.host}:${dir}${this.user === "root" ? "#" : "$"}`;
  }

  display(path: string): string {
    return this.os === "windows" ? `C:${path.replaceAll("/", "\\")}` : path;
  }

  resolve(path: string): string {
    const p = this.os === "windows" ? path.replace(/^[cC]:/, "").replaceAll("\\", "/") : path;
    return VirtualFs.normalize(this.cwd, p || (this.os === "windows" ? "/" : "."), this.home);
  }

  node(path: string): Node | null {
    return this.fs.get(this.resolve(path), this.os === "windows");
  }

  allowed(node: Node, bit: 4 | 2 | 1, asRoot = false): boolean {
    if (asRoot || this.user === "root" || this.os === "windows") return true;
    const groups = [this.user, ...(this.config.groups ?? [])];
    const shift = node.owner === this.user ? 6 : groups.includes(node.group) ? 3 : 0;
    return ((node.mode >> shift) & bit) !== 0;
  }

  /** True when every directory on the way to the path can be entered. */
  reachable(path: string, asRoot = false): boolean {
    let node = this.fs.root;
    for (const part of this.resolve(path).split("/").filter(Boolean).slice(0, -1)) {
      const next = node.children.get(part);
      if (!next) return true;
      if (next.kind === "dir" && !this.allowed(next, 1, asRoot)) return false;
      node = next;
    }
    return true;
  }

  read(path: string, asRoot = false): string {
    const node = this.node(path);
    if (!this.reachable(path, asRoot)) throw new FsError("Permission denied");
    if (!node) throw new FsError("No such file or directory");
    if (node.kind === "dir") throw new FsError("Is a directory");
    if (!this.allowed(node, 4, asRoot)) throw new FsError("Permission denied");
    return node.content;
  }

  write(path: string, content: string, append = false, asRoot = false): void {
    const full = this.resolve(path);
    const [dirPath, name] = VirtualFs.split(full);
    const dir = this.fs.get(dirPath, this.os === "windows");
    if (!dir || dir.kind !== "dir") throw new FsError("No such file or directory");
    const existing = this.fs.get(full, this.os === "windows");
    if (existing?.kind === "dir") throw new FsError("Is a directory");
    if (!this.reachable(path, asRoot) || !this.allowed(existing ?? dir, 2, asRoot)) throw new FsError("Permission denied");
    const node = existing ?? this.fs.node("file", asRoot ? "root" : this.user);
    const next = append ? node.content + content : content;
    if (next.length > 64 * 1024) throw new FsError("File too large");
    node.content = next;
    if (!existing) dir.children.set(name, node);
  }

  private tokenize(line: string): Token[] {
    const tokens: Token[] = [];
    let text = "";
    let active = false;
    let quoted = false;
    const flush = () => {
      if (active) tokens.push({ text, quoted });
      text = "";
      active = false;
      quoted = false;
    };
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === "'" && this.os === "linux") {
        const end = line.indexOf("'", i + 1);
        if (end < 0) throw new SyntaxError("unexpected EOF while looking for matching `''");
        text += line.slice(i + 1, end);
        active = quoted = true;
        i = end;
      } else if (ch === '"') {
        active = quoted = true;
        i++;
        while (i < line.length && line[i] !== '"') {
          if (this.os === "linux" && line[i] === "\\" && '"\\$'.includes(line[i + 1] ?? "")) i++;
          else if (this.os === "linux" && line[i] === "$") {
            const [value, used] = this.variable(line, i);
            text += value;
            i += used;
            continue;
          }
          text += line[i++];
        }
        if (i >= line.length) throw new SyntaxError('unexpected EOF while looking for matching `"\'');
      } else if (ch === "\\" && this.os === "linux") {
        text += line[++i] ?? "";
        active = quoted = true;
      } else if (ch === "$" && this.os === "linux") {
        const [value, used] = this.variable(line, i);
        text += value;
        active = true;
        i += used - 1;
      } else if (/\s/.test(ch)) flush();
      else if ("|&;<>".includes(ch)) {
        if (ch === ">" && text === "2" && !quoted) {
          text = "2";
          tokens.push({ text: line[i + 1] === ">" ? "2>>" : "2>", quoted: false, op: true });
          if (line[i + 1] === ">") i++;
          text = "";
          active = false;
          continue;
        }
        flush();
        const two = line.slice(i, i + 2);
        const op = ["||", "&&", ">>"].includes(two) ? two : ch;
        tokens.push({ text: op, quoted: false, op: true });
        i += op.length - 1;
      } else if (ch === "#" && !active && this.os === "linux") break;
      else {
        text += ch;
        active = true;
      }
    }
    flush();
    return tokens;
  }

  private variable(line: string, i: number): [string, number] {
    if (line[i + 1] === "?") return [String(this.lastCode), 2];
    const m = /^\$(\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/.exec(line.slice(i));
    if (!m) return ["$", 1];
    const env: Record<string, string> = {
      HOME: this.home, USER: this.user, PWD: this.cwd, HOSTNAME: this.config.host, SHELL: "/bin/bash",
      PATH: "/usr/local/bin:/usr/bin:/bin",
    };
    const name = m[2] ?? m[3] ?? "";
    return [Object.hasOwn(env, name) ? env[name]! : "", m[0].length];
  }

  private expand(token: Token): string[] {
    if (token.quoted) return [token.text];
    if (token.text.startsWith("~") && this.os === "linux") {
      if (token.text === "~" || token.text.startsWith("~/")) return [this.home + token.text.slice(1)];
    }
    if (this.os === "windows" || !/[*?]/.test(token.text)) return [token.text];
    const i = token.text.lastIndexOf("/");
    const prefix = i >= 0 ? token.text.slice(0, i + 1) : "";
    const glob = token.text.slice(i + 1);
    if (/[*?]/.test(prefix)) return [token.text];
    const dir = this.node(prefix || ".");
    if (!dir || dir.kind !== "dir") return [token.text];
    const names = [...dir.children.keys()].filter((n) => (glob.startsWith(".") || !n.startsWith(".")) && globMatch(glob, n)).sort();
    return names.length ? names.map((n) => prefix + n) : [token.text];
  }

  private exec(words: string[], stdin: string, asRoot = false): Result {
    const [name = "", ...args] = words;
    if (this.os === "linux" && name === "sudo") {
      if (args[0] === "-l") {
        return ok(this.config.sudo ? `User ${this.user} may run the following commands on ${this.config.host}:\n    (ALL : ALL) ALL` : `Sorry, user ${this.user} may not run sudo on ${this.config.host}.`);
      }
      if (!this.config.sudo && this.user !== "root") return fail(`${this.user} is not in the sudoers file.`);
      if (!args.length) return fail("usage: sudo command");
      return this.exec(args, stdin, true);
    }
    const key = this.os === "windows" ? name.toLowerCase().replace(/\.exe$/, "") : name;
    const command = Object.hasOwn(this.commands, key) ? this.commands[key] : undefined;
    if (!command) {
      return this.os === "windows"
        ? fail(`'${name}' is not recognized as an internal or external command,\noperable program or batch file.`)
        : fail(`${name}: command not found. Type help to see what this simulator supports.`, 127);
    }
    try {
      return command.run({ args, stdin, shell: this, asRoot: asRoot || this.user === "root", name: key });
    } catch (error) {
      if (error instanceof FsError || error instanceof PatternError) return fail(`${name}: ${error.message}`);
      throw error;
    }
  }

  private pipeline(tokens: Token[]): Result {
    const stages: Token[][] = [[]];
    for (const t of tokens) {
      if (t.op && t.text === "|") stages.push([]);
      else stages.at(-1)!.push(t);
    }
    let stdin = "";
    let errors = "";
    let code = 0;
    for (const [index, stage] of stages.entries()) {
      const words: string[] = [];
      let target: { path: string; append: boolean } | null = null;
      let dropErrors = false;
      for (let i = 0; i < stage.length; i++) {
        const t = stage[i]!;
        if (!t.op) {
          words.push(...this.expand(t));
          continue;
        }
        const path = stage[++i]?.text;
        if (!path) throw new SyntaxError("syntax error near unexpected token `newline'");
        if (t.text === "<") stdin = this.read(path);
        else if (t.text === "2>" || t.text === "2>>") dropErrors = true;
        else if (t.text === ">" || t.text === ">>") target = { path, append: t.text === ">>" };
        else throw new SyntaxError(`syntax error near unexpected token \`${t.text}'`);
      }
      if (!words.length) throw new SyntaxError("syntax error near unexpected token `|'");
      const result = this.exec(words, stdin);
      code = result.code;
      if (result.err && !dropErrors) errors += `${result.err}\n`;
      const last = index === stages.length - 1;
      if (target) {
        this.write(target.path, result.out ? `${result.out}\n` : "", target.append);
        stdin = "";
      } else stdin = last || !result.out ? result.out : `${result.out}\n`;
    }
    return { out: errors + stdin, code };
  }

  /** Runs one line and returns what the terminal should print. */
  run(line: string): { output: string; clear?: boolean } {
    const input = line.slice(0, LIMITS.line).trim();
    if (!input) return { output: "" };
    this.history.push(input);
    if (input === "clear" || (this.os === "windows" && input.toLowerCase() === "cls")) return { output: "", clear: true };
    const outputs: string[] = [];
    try {
      const tokens = this.tokenize(input);
      let group: Token[] = [];
      let gate: string | null = null;
      const flush = () => {
        if (!group.length) return;
        const skip = (gate === "&&" && this.lastCode !== 0) || (gate === "||" && this.lastCode === 0);
        if (!skip) {
          const result = this.pipeline(group);
          this.lastCode = result.code;
          if (result.out) outputs.push(result.out.replace(/\n$/, ""));
        }
        group = [];
      };
      for (const t of tokens) {
        if (t.op && ["&&", "||", ";"].includes(t.text)) {
          flush();
          gate = t.text;
        } else if (t.op && t.text === "&") {
          if (this.os === "linux") throw new SyntaxError("background jobs are not supported in this simulator");
          flush();
          gate = ";";
        } else group.push(t);
      }
      flush();
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof FsError) {
        this.lastCode = 2;
        outputs.push(`${this.os === "windows" ? "" : "bash: "}${error.message}`);
      } else throw error;
    }
    const output = outputs.join("\n");
    return { output: output.length > LIMITS.output ? `${output.slice(0, LIMITS.output)}\n[output truncated]` : output };
  }
}
