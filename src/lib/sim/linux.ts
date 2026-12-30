import { FsError, modeString, VirtualFs, type Node } from "./fs";
import { networkCommands } from "./network";
import { globMatch, Pattern } from "./regex";
import { sha256 } from "./sha256";
import { fail, ok, type Command, type Invocation, type Result } from "./shell";

const lines = (text: string) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));

/** Splits combined short flags (-la) from operands. `valued` flags take the next argument. */
function parse(args: string[], valued = "") {
  const flags = new Set<string>();
  const values: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--") && a.length > 2) flags.add(a.slice(2));
    else if (a.startsWith("-") && a.length > 1 && !/^-\d+$/.test(a)) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j]!;
        if (valued.includes(f)) {
          values[f] = a.slice(j + 1) || args[++i] || "";
          flags.add(f);
          break;
        }
        flags.add(f);
      }
    } else if (/^-\d+$/.test(a)) values.n = a.slice(1);
    else rest.push(a);
  }
  return { flags, values, rest };
}

/** Reads each file argument, or stdin when there are none. */
function inputs({ shell, stdin, asRoot }: Invocation, files: string[]): { name: string; text: string; error?: string }[] {
  if (!files.length) return [{ name: "", text: stdin }];
  return files.map((name) => {
    try {
      return { name, text: shell.read(name, asRoot) };
    } catch (e) {
      if (e instanceof FsError) return { name, text: "", error: e.message };
      throw e;
    }
  });
}

/** Some tools print results and errors in the same run. Errors go to a separate stream, so 2> can drop them. */
const mixed = (out: string[], err: string[], code = err.length ? 1 : 0): Result => ({ out: out.join("\n"), err: err.join("\n"), code });

function listEntry(name: string, node: Node, long: boolean): string {
  if (!long) return name;
  const size = node.kind === "dir" ? 4096 : new TextEncoder().encode(node.content).length;
  return `${modeString(node)} ${node.kind === "dir" ? 2 : 1} ${node.owner.padEnd(8)} ${node.group.padEnd(8)} ${String(size).padStart(6)} ${node.mtime} ${name}`;
}

function parseMode(spec: string, node: Node): number | null {
  if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8);
  let mode = node.mode;
  for (const clause of spec.split(",")) {
    const m = /^([ugoa]*)([+=-])([rwxst]*)$/.exec(clause);
    if (!m) return null;
    const who = m[1] || "a";
    const perms = m[3]!;
    for (const [cls, shift, special] of [["u", 6, 0o4000], ["g", 3, 0o2000], ["o", 0, 0]] as const) {
      if (!who.includes(cls) && !who.includes("a")) continue;
      let bits = 0;
      if (perms.includes("r")) bits |= 4 << shift;
      if (perms.includes("w")) bits |= 2 << shift;
      if (perms.includes("x")) bits |= 1 << shift;
      if (perms.includes("s")) bits |= special;
      if (m[2] === "+") mode |= bits;
      else if (m[2] === "-") mode &= ~bits;
      else mode = (mode & ~((7 << shift) | special)) | bits;
    }
    if (perms.includes("t")) mode = m[2] === "-" ? mode & ~0o1000 : mode | 0o1000;
  }
  return mode;
}

function describe(node: Node): string {
  if (node.kind === "dir") return "directory";
  const c = node.content;
  if (!c) return "empty";
  if (c.startsWith("MZ")) return "PE32+ executable (console) x86-64, for MS Windows";
  if (c.startsWith("\u007fELF")) return "ELF 64-bit LSB executable, x86-64, dynamically linked";
  if (c.startsWith("%PDF")) return "PDF document, version 1.7";
  if (c.startsWith("PK")) return "Zip archive data";
  if (c.startsWith("\u0089PNG")) return "PNG image data";
  if (c.startsWith("#!")) return `${c.slice(2).split("\n")[0]!.trim().split("/").pop()} script, ASCII text executable`;
  if (/^\s*[[{]/.test(c)) return "JSON text data";
  return "ASCII text";
}

function changeOwner({ args, shell, asRoot, name }: Invocation): Result {
  const { flags, rest } = parse(args);
  const [spec, ...paths] = rest;
  if (!spec || !paths.length) return fail(`${name}: missing operand`);
  if (!asRoot) return fail(`${name}: changing ownership of '${paths[0]}': Operation not permitted`);
  const [owner, group] = name === "chgrp" ? [undefined, spec] : spec.split(":");
  for (const path of paths) {
    if (!shell.node(path)) return fail(`${name}: cannot access '${path}': No such file or directory`);
    const targets = flags.has("R") ? [...shell.fs.walk(shell.resolve(path))].map(([, n]) => n) : [shell.node(path)!];
    for (const node of targets) {
      if (owner) node.owner = owner;
      if (group) node.group = group;
    }
  }
  return ok();
}

export const linuxCommands: Record<string, Command> = {
  help: {
    summary: "List the commands this simulator supports",
    usage: "help [command]",
    run: ({ args, shell }) => {
      const one = args[0] && Object.hasOwn(shell.commands, args[0]) ? shell.commands[args[0]] : undefined;
      if (one) return ok(`${one.usage}\n  ${one.summary}`);
      if (args[0]) return fail(`help: no help topics match '${args[0]}'`);
      const names = Object.keys(shell.commands).sort();
      return ok(`Supported commands:\n  ${names.join("  ")}\n\nPipes, redirects, quotes, && and ; also work. Try: help grep`);
    },
  },
  man: { summary: "Show a short manual entry", usage: "man command", run: (i) => (i.args[0] ? linuxCommands.help!.run(i) : fail("What manual page do you want?")) },
  pwd: { summary: "Print the current directory", usage: "pwd", run: ({ shell }) => ok(shell.cwd) },
  whoami: { summary: "Print the current user", usage: "whoami", run: ({ shell, asRoot }) => ok(asRoot ? "root" : shell.user) },
  hostname: { summary: "Print the machine name", usage: "hostname", run: ({ shell }) => ok(shell.config.host) },
  history: { summary: "List the commands you have run", usage: "history", run: ({ shell }) => ok(shell.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join("\n")) },
  clear: { summary: "Clear the screen", usage: "clear", run: () => ok() },
  uname: {
    summary: "Print system information",
    usage: "uname [-a]",
    run: ({ args, shell }) => ok(args.includes("-a") ? `Linux ${shell.config.host} 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux` : args.includes("-r") ? "6.8.0-45-generic" : "Linux"),
  },
  id: {
    summary: "Show user and group identities",
    usage: "id [user]",
    run: ({ args, shell, asRoot }) => {
      if (asRoot && !args[0]) return ok("uid=0(root) gid=0(root) groups=0(root)");
      const name = args[0] ?? shell.user;
      if (name === "root") return ok("uid=0(root) gid=0(root) groups=0(root)");
      const known = shell.config.users?.find((u) => u.name === name);
      if (name !== shell.user && !known) return fail(`id: '${name}': no such user`);
      const groups = name === shell.user ? (shell.config.groups ?? []) : known!.groups;
      const extra = groups.map((g, i) => `${g === "sudo" ? 27 : 1100 + i}(${g})`);
      return ok(`uid=1000(${name}) gid=1000(${name}) groups=${[`1000(${name})`, ...extra].join(",")}`);
    },
  },
  groups: { summary: "List your groups", usage: "groups", run: ({ shell }) => ok([shell.user, ...(shell.config.groups ?? [])].join(" ")) },
  cd: {
    summary: "Change directory",
    usage: "cd [directory]",
    run: ({ args, shell, asRoot }) => {
      const target = args[0] ?? shell.home;
      const node = shell.node(target);
      if (!node) return fail(`cd: ${target}: No such file or directory`);
      if (node.kind !== "dir") return fail(`cd: ${target}: Not a directory`);
      if (!shell.reachable(target, asRoot) || !shell.allowed(node, 1, asRoot)) return fail(`cd: ${target}: Permission denied`);
      shell.cwd = shell.resolve(target);
      return ok();
    },
  },
  ls: {
    summary: "List directory contents",
    usage: "ls [-l] [-a] [-R] [path]",
    run: ({ args, shell, asRoot }) => {
      const { flags, rest } = parse(args);
      const long = flags.has("l");
      const targets = rest.length ? rest : ["."];
      const out: string[] = [];
      const err: string[] = [];
      const listDir = (label: string, node: Node, heading: boolean) => {
        if (!shell.allowed(node, 4, asRoot)) {
          err.push(`ls: cannot open directory '${label}': Permission denied`);
          return;
        }
        if (heading) out.push(`${out.length ? "\n" : ""}${label}:`);
        const entries: [string, Node][] = [...node.children.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
        const visible = entries.filter(([n]) => flags.has("a") || flags.has("A") || !n.startsWith("."));
        if (flags.has("a")) visible.unshift([".", node], ["..", node]);
        if (long) {
          out.push(`total ${visible.length * 4}`);
          out.push(...visible.map(([n, child]) => listEntry(n, child, true)));
        } else if (visible.length) out.push(visible.map(([n]) => n).join(flags.has("1") ? "\n" : "  "));
        if (flags.has("R")) for (const [n, child] of visible) if (child.kind === "dir" && n !== "." && n !== "..") listDir(`${label}/${n}`, child, true);
      };
      for (const target of targets) {
        const node = shell.reachable(target, asRoot) ? shell.node(target) : null;
        if (!node) {
          err.push(`ls: cannot access '${target}': ${shell.reachable(target, asRoot) ? "No such file or directory" : "Permission denied"}`);
        } else if (node.kind === "file" || flags.has("d")) out.push(listEntry(target, node, long));
        else listDir(target, node, targets.length > 1 || flags.has("R"));
      }
      return mixed(out, err);
    },
  },
  cat: {
    summary: "Print file contents",
    usage: "cat [-n] file...",
    run: (i) => {
      const { flags, rest } = parse(i.args);
      const out: string[] = [];
      const err: string[] = [];
      let n = 0;
      for (const f of inputs(i, rest)) {
        if (f.error) err.push(`cat: ${f.name}: ${f.error}`);
        else for (const l of lines(f.text)) out.push(flags.has("n") ? `${String(++n).padStart(6)}  ${l}` : l);
      }
      return mixed(out, err);
    },
  },
  head: { summary: "Print the first lines of a file", usage: "head [-n count] file", run: (i) => slice(i, true) },
  tail: { summary: "Print the last lines of a file", usage: "tail [-n count] file", run: (i) => slice(i, false) },
  wc: {
    summary: "Count lines, words and bytes",
    usage: "wc [-l] [-w] [-c] [file]",
    run: (i) => {
      const { flags, rest } = parse(i.args);
      return ok(
        inputs(i, rest)
          .map((f) => {
            if (f.error) return `wc: ${f.name}: ${f.error}`;
            const l = lines(f.text).length;
            const w = f.text.split(/\s+/).filter(Boolean).length;
            const all = !flags.has("l") && !flags.has("w") && !flags.has("c");
            const parts = [(all || flags.has("l")) && l, (all || flags.has("w")) && w, (all || flags.has("c")) && f.text.length].filter((x) => x !== false);
            return `${parts.join(" ")}${f.name ? ` ${f.name}` : ""}`;
          })
          .join("\n"),
      );
    },
  },
  grep: {
    summary: "Print lines that match a pattern",
    usage: "grep [-i] [-v] [-n] [-c] [-r] [-E] [-o] [-l] pattern [file...]",
    run: (i) => {
      const { flags, values, rest } = parse(i.args, "e");
      const source = values.e ?? rest.shift();
      if (source === undefined) return fail("usage: grep [options] pattern [file...]", 2);
      // Basic syntax treats + ? | ( ) { } literally; -E and -P give them meaning.
      const extended = flags.has("E") || flags.has("P");
      const literal = flags.has("F") ? source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : extended ? source : source.replace(/\\?[+?|(){}]/g, (m) => (m.length === 2 ? m[1]! : `\\${m}`));
      const pattern = new Pattern(literal, { ignoreCase: flags.has("i") });
      let files = rest;
      if (flags.has("r") || flags.has("R")) {
        files = (rest.length ? rest : ["."]).flatMap((base) => {
          const full = i.shell.resolve(base);
          return [...i.shell.fs.walk(full)].filter(([, n]) => n.kind === "file").map(([p]) => (base === "." ? p.slice(full.length + 1) : base.replace(/\/$/, "") + p.slice(full.length)));
        });
      }
      const label = files.length > 1 || flags.has("r") || flags.has("R");
      const out: string[] = [];
      const err: string[] = [];
      let hits = 0;
      for (const f of inputs(i, files)) {
        const prefix = label && !flags.has("h") ? `${f.name}:` : "";
        if (f.error) {
          err.push(`grep: ${f.name}: ${f.error}`);
          continue;
        }
        let count = 0;
        lines(f.text).forEach((line, idx) => {
          if (pattern.test(line) === flags.has("v")) return;
          count++;
          if (flags.has("c") || flags.has("l")) return;
          const at = prefix + (flags.has("n") ? `${idx + 1}:` : "");
          if (flags.has("o")) out.push(...pattern.findAll(line).map((m) => at + m));
          else out.push(at + line);
        });
        hits += count;
        if (flags.has("c")) out.push(prefix + count);
        if (flags.has("l") && count) out.push(f.name);
      }
      return mixed(out, err, hits ? 0 : 1);
    },
  },
  sort: {
    summary: "Sort lines",
    usage: "sort [-n] [-r] [-u] [file]",
    run: (i) => {
      const { flags, rest } = parse(i.args, "k");
      const all = inputs(i, rest);
      const bad = all.find((f) => f.error);
      if (bad) return fail(`sort: cannot read: ${bad.name}: ${bad.error}`);
      let out = all.flatMap((f) => lines(f.text));
      out.sort((a, b) => (flags.has("n") ? (parseFloat(a) || 0) - (parseFloat(b) || 0) || (a < b ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0));
      if (flags.has("r")) out.reverse();
      if (flags.has("u")) out = [...new Set(out)];
      return ok(out.join("\n"));
    },
  },
  uniq: {
    summary: "Collapse repeated adjacent lines",
    usage: "uniq [-c] [-d] [file]",
    run: (i) => {
      const { flags, rest } = parse(i.args);
      const [f] = inputs(i, rest);
      if (f!.error) return fail(`uniq: ${f!.name}: ${f!.error}`);
      const runs: [string, number][] = [];
      for (const l of lines(f!.text)) {
        const last = runs.at(-1);
        if (last && last[0] === l) last[1]++;
        else runs.push([l, 1]);
      }
      return ok(runs.filter(([, n]) => !flags.has("d") || n > 1).map(([l, n]) => (flags.has("c") ? `${String(n).padStart(7)} ${l}` : l)).join("\n"));
    },
  },
  cut: {
    summary: "Print selected fields of each line",
    usage: "cut -d DELIM -f LIST [file]",
    run: (i) => {
      const { values, rest } = parse(i.args, "df");
      if (!values.f) return fail("cut: you must specify a list of fields with -f");
      const wanted = values.f.split(",").flatMap((part) => {
        const [a, b] = part.split("-").map(Number);
        return b ? Array.from({ length: Math.min(b - a! + 1, 50) }, (_, k) => a! + k) : [a!];
      });
      const d = values.d ?? "\t";
      return ok(inputs(i, rest).flatMap((f) => (f.error ? [`cut: ${f.name}: ${f.error}`] : lines(f.text).map((l) => (l.includes(d) ? wanted.map((n) => l.split(d)[n - 1]).filter((x) => x !== undefined).join(d) : l)))).join("\n"));
    },
  },
  awk: {
    summary: "Print whitespace-separated columns (simplified)",
    usage: "awk [-F sep] '{print $1, $2}' [file]",
    run: (i) => {
      const { values, rest } = parse(i.args, "F");
      const m = /^\{\s*print\s*(.*?)\s*\}$/.exec(rest.shift() ?? "");
      if (!m) return fail("awk: this simulator supports only the form '{print $1, $2}'");
      const cols = (m[1] || "$0").split(",").map((c) => /^\s*\$(NF|\d+)\s*$/.exec(c)?.[1]);
      if (cols.some((c) => c === undefined)) return fail("awk: this simulator supports only the form '{print $1, $2}'");
      return ok(
        inputs(i, rest).flatMap((f) => (f.error ? [`awk: cannot open ${f.name} (${f.error})`] : lines(f.text).map((l) => {
          const parts = values.F ? l.split(values.F) : l.trim().split(/\s+/);
          return cols.map((c) => (c === "0" ? l : c === "NF" ? parts.at(-1) : parts[Number(c) - 1]) ?? "").join(" ");
        }))).join("\n"),
      );
    },
  },
  tr: {
    summary: "Replace or delete characters",
    usage: "tr SET1 SET2 | tr -d SET1",
    run: ({ args, stdin }) => {
      const del = args[0] === "-d";
      const expandSet = (s = "") => s.replace(/(.)-(.)/g, (_, a: string, b: string) => Array.from({ length: Math.max(0, Math.min(b.charCodeAt(0) - a.charCodeAt(0) + 1, 128)) }, (_, k) => String.fromCharCode(a.charCodeAt(0) + k)).join(""));
      const from = expandSet(args[del ? 1 : 0]);
      const to = expandSet(args[1]);
      return ok([...stdin.replace(/\n$/, "")].flatMap((c) => {
        const at = from.indexOf(c);
        return at < 0 ? [c] : del ? [] : [to[Math.min(at, to.length - 1)] ?? c];
      }).join(""));
    },
  },
  echo: { summary: "Print text", usage: "echo text", run: ({ args }) => ok((args[0] === "-n" ? args.slice(1) : args).join(" ")) },
  find: {
    summary: "Search for files by name, type, owner or permission",
    usage: "find [path] [-name GLOB] [-type f|d] [-user NAME] [-perm MODE]",
    run: ({ args, shell, asRoot }) => {
      const base = args[0] && !args[0].startsWith("-") ? args.shift()! : ".";
      if (!shell.node(base)) return fail(`find: '${base}': No such file or directory`);
      const tests: ((name: string, n: Node) => boolean)[] = [];
      while (args.length) {
        const flag = args.shift()!;
        const value = args.shift();
        if (value === undefined) return fail(`find: missing argument to '${flag}'`);
        if (flag === "-name") tests.push((name) => globMatch(value, name));
        else if (flag === "-iname") tests.push((name) => globMatch(value.toLowerCase(), name.toLowerCase()));
        else if (flag === "-type") tests.push((_, n) => n.kind === (value === "d" ? "dir" : "file"));
        else if (flag === "-user") tests.push((_, n) => n.owner === value);
        else if (flag === "-perm") {
          const m = /^([-/]?)([0-7]{3,4})$/.exec(value);
          if (!m) return fail(`find: invalid mode '${value}'`);
          const bits = parseInt(m[2]!, 8);
          tests.push((_, n) => (m[1] === "-" ? (n.mode & bits) === bits : m[1] === "/" ? (n.mode & bits) !== 0 : n.mode === bits));
        } else return fail(`find: unknown predicate '${flag}'`);
      }
      const full = shell.resolve(base);
      const out: string[] = [];
      const err: string[] = [];
      const visit = (path: string, label: string, name: string, node: Node) => {
        if (tests.every((t) => t(name, node))) out.push(label);
        if (node.kind !== "dir") return;
        if (!shell.allowed(node, 4, asRoot)) {
          err.push(`find: '${label}': Permission denied`);
          return;
        }
        for (const [child, n] of [...node.children.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) visit(`${path}/${child}`, `${label === "/" ? "" : label}/${child}`, child, n);
      };
      visit(full, base.length > 1 ? base.replace(/\/$/, "") : base, VirtualFs.split(full)[1] || "/", shell.node(base)!);
      return mixed(out, err);
    },
  },
  mkdir: {
    summary: "Create a directory",
    usage: "mkdir [-p] directory",
    run: ({ args, shell, asRoot }) => {
      const { flags, rest } = parse(args);
      if (!rest.length) return fail("mkdir: missing operand");
      for (const path of rest) {
        const parts = shell.resolve(path).split("/").filter(Boolean);
        let node = shell.fs.root;
        for (const [idx, part] of parts.entries()) {
          const next = node.children.get(part);
          const last = idx === parts.length - 1;
          if (next) {
            if (last && !flags.has("p")) return fail(`mkdir: cannot create directory '${path}': File exists`);
            if (next.kind !== "dir") return fail(`mkdir: cannot create directory '${path}': Not a directory`);
            node = next;
          } else {
            if (!last && !flags.has("p")) return fail(`mkdir: cannot create directory '${path}': No such file or directory`);
            if (!shell.allowed(node, 2, asRoot)) return fail(`mkdir: cannot create directory '${path}': Permission denied`);
            const made = shell.fs.node("dir", asRoot ? "root" : shell.user);
            node.children.set(part, made);
            node = made;
          }
        }
      }
      return ok();
    },
  },
  touch: {
    summary: "Create an empty file",
    usage: "touch file",
    run: ({ args, shell, asRoot }) => {
      for (const path of args) if (!shell.node(path)) shell.write(path, "", false, asRoot);
      return args.length ? ok() : fail("touch: missing file operand");
    },
  },
  rm: {
    summary: "Remove files",
    usage: "rm [-r] [-f] path",
    run: ({ args, shell, asRoot }) => {
      const { flags, rest } = parse(args);
      if (!rest.length) return fail("rm: missing operand");
      for (const path of rest) {
        const node = shell.node(path);
        if (!node) {
          if (flags.has("f")) continue;
          return fail(`rm: cannot remove '${path}': No such file or directory`);
        }
        if (node.kind === "dir" && !flags.has("r") && !flags.has("R")) return fail(`rm: cannot remove '${path}': Is a directory`);
        const [dirPath, name] = VirtualFs.split(shell.resolve(path));
        if (!name) return fail("rm: it is dangerous to operate recursively on '/'");
        const dir = shell.fs.get(dirPath)!;
        if (!shell.allowed(dir, 2, asRoot)) return fail(`rm: cannot remove '${path}': Permission denied`);
        dir.children.delete(name);
      }
      return ok();
    },
  },
  cp: { summary: "Copy files", usage: "cp [-r] source destination", run: (i) => transfer(i, false) },
  mv: { summary: "Move or rename files", usage: "mv source destination", run: (i) => transfer(i, true) },
  chmod: {
    summary: "Change permissions",
    usage: "chmod MODE file   (644, u+x, go-rwx)",
    run: ({ args, shell, asRoot }) => {
      const recursive = args[0] === "-R";
      const [spec, ...paths] = recursive ? args.slice(1) : args;
      if (!spec || !paths.length) return fail("chmod: missing operand");
      for (const path of paths) {
        const node = shell.node(path);
        if (!node) return fail(`chmod: cannot access '${path}': No such file or directory`);
        if (!asRoot && node.owner !== shell.user) return fail(`chmod: changing permissions of '${path}': Operation not permitted`);
        const targets = recursive ? [...shell.fs.walk(shell.resolve(path))].map(([, n]) => n) : [node];
        for (const t of targets) {
          const mode = parseMode(spec, t);
          if (mode === null) return fail(`chmod: invalid mode: '${spec}'`);
          t.mode = mode;
        }
      }
      return ok();
    },
  },
  chown: { summary: "Change owner (needs sudo)", usage: "sudo chown user[:group] file", run: changeOwner },
  chgrp: { summary: "Change group (needs sudo)", usage: "sudo chgrp group file", run: changeOwner },
  stat: {
    summary: "Show file metadata",
    usage: "stat file",
    run: ({ args, shell }) => {
      const node = args[0] ? shell.node(args[0]) : null;
      if (!node) return fail(`stat: cannot stat '${args[0] ?? ""}': No such file or directory`);
      const octal = (node.mode & 0o7777).toString(8).padStart(4, "0");
      return ok(`  File: ${args[0]}\n  Size: ${node.content.length}\t${node.kind === "dir" ? "directory" : "regular file"}\nAccess: (${octal}/${modeString(node)})  Uid: ${node.owner}   Gid: ${node.group}\nModify: ${node.mtime}`);
    },
  },
  file: {
    summary: "Identify a file by its content",
    usage: "file path",
    run: ({ args, shell }) => args.length ? ok(args.map((p) => { const n = shell.node(p); return `${p}: ${n ? describe(n) : "cannot open (No such file or directory)"}`; }).join("\n")) : fail("Usage: file path"),
  },
  strings: {
    summary: "Print readable text found in a file",
    usage: "strings [-n length] file",
    run: (i) => {
      const { values, rest } = parse(i.args, "n");
      const min = Math.max(1, Number(values.n ?? 4) || 4);
      const [f] = inputs(i, rest);
      if (f!.error) return fail(`strings: '${f!.name}': ${f!.error}`);
      return ok(f!.text.split(/[^\x20-\x7e]+/).filter((s) => s.length >= min).join("\n"));
    },
  },
  sha256sum: {
    summary: "Compute or check SHA-256 hashes",
    usage: "sha256sum file | sha256sum -c list",
    run: (i) => {
      const { flags, rest } = parse(i.args);
      if (flags.has("c")) {
        const [list] = inputs(i, rest);
        if (list!.error) return fail(`sha256sum: ${list!.name}: ${list!.error}`);
        let bad = 0;
        const out = lines(list!.text).map((l) => {
          const [hash = "", name = ""] = l.trim().split(/\s+\*?/);
          const [f] = inputs(i, [name]);
          const good = !f!.error && sha256(f!.text) === hash;
          if (!good) bad++;
          return `${name}: ${f!.error ? "FAILED open or read" : good ? "OK" : "FAILED"}`;
        });
        return mixed(out, bad ? [`sha256sum: WARNING: ${bad} computed checksum${bad > 1 ? "s" : ""} did NOT match`] : []);
      }
      return ok(inputs(i, rest).map((f) => (f.error ? `sha256sum: ${f.name}: ${f.error}` : `${sha256(f.text)}  ${f.name || "-"}`)).join("\n"));
    },
  },
  base64: {
    summary: "Encode or decode Base64",
    usage: "base64 [-d] [file]",
    run: (i) => {
      const { flags, rest } = parse(i.args);
      const [f] = inputs(i, rest);
      if (f!.error) return fail(`base64: ${f!.name}: ${f!.error}`);
      try {
        if (flags.has("d")) {
          const bytes = Uint8Array.from(atob(f!.text.replace(/\s/g, "")), (c) => c.charCodeAt(0));
          return ok(new TextDecoder().decode(bytes).replace(/\n$/, ""));
        }
        return ok(btoa(String.fromCharCode(...new TextEncoder().encode(f!.text))));
      } catch {
        return fail("base64: invalid input");
      }
    },
  },
  ps: {
    summary: "List processes",
    usage: "ps [aux | -ef]",
    run: ({ args, shell }) => {
      const all = args.length > 0;
      const procs = shell.processes.filter((p) => all || p.user === shell.user);
      if (args[0]?.includes("e")) {
        return ok(["UID        PID  PPID CMD", ...procs.map((p) => `${p.user.padEnd(8)} ${String(p.pid).padStart(5)} ${String(p.ppid ?? 1).padStart(5)} ${p.command}`)].join("\n"));
      }
      return ok(["USER       PID %CPU %MEM COMMAND", ...procs.map((p) => `${p.user.padEnd(8)} ${String(p.pid).padStart(5)} ${(p.cpu ?? "0.0").padStart(4)} ${(p.mem ?? "0.1").padStart(4)} ${p.command}`)].join("\n"));
    },
  },
  kill: {
    summary: "Stop a process",
    usage: "kill [-9] PID",
    run: ({ args, shell, asRoot }) => {
      const pid = args.find((a) => /^\d+$/.test(a));
      const proc = shell.processes.find((p) => String(p.pid) === pid);
      if (!pid) return fail("kill: usage: kill [-9] pid");
      if (!proc) return fail(`kill: (${pid}) - No such process`);
      if (!asRoot && proc.user !== shell.user) return fail(`kill: (${pid}) - Operation not permitted`);
      shell.processes = shell.processes.filter((p) => p !== proc);
      return ok();
    },
  },
  systemctl: {
    summary: "Inspect and control services",
    usage: "systemctl status|start|stop|restart|enable|disable NAME, systemctl list-units",
    run: ({ args, shell, asRoot }) => {
      const [action = "list-units", rawName] = args;
      if (action === "list-units") return ok(["UNIT                 ACTIVE    DESCRIPTION", ...shell.services.map((s) => `${`${s.name}.service`.padEnd(20)} ${(s.active ? "active" : "inactive").padEnd(9)} ${s.description}`)].join("\n"));
      const svc = shell.services.find((s) => s.name === rawName?.replace(/\.service$/, ""));
      if (!svc) return fail(`Unit ${rawName ?? ""}.service could not be found.`, 4);
      if (action === "status") return ok(`${svc.name}.service - ${svc.description}\n   Loaded: loaded (${svc.enabled ? "enabled" : "disabled"})\n   Active: ${svc.active ? "active (running)" : "inactive (dead)"}${svc.log?.length ? `\n\n${svc.log.slice(-5).join("\n")}` : ""}`);
      if (!["start", "stop", "restart", "enable", "disable"].includes(action)) return fail(`Unknown command verb ${action}.`);
      if (!asRoot) return fail(`Failed to ${action} ${svc.name}.service: Access denied`);
      if (action === "enable" || action === "disable") svc.enabled = action === "enable";
      else svc.active = action !== "stop";
      if (action === "stop") shell.processes = shell.processes.filter((p) => p.service !== svc.name);
      return ok();
    },
  },
  journalctl: {
    summary: "Read service logs",
    usage: "journalctl -u NAME",
    run: ({ args, shell }) => {
      const { values } = parse(args, "un");
      const svc = shell.services.find((s) => s.name === values.u?.replace(/\.service$/, ""));
      return ok(svc ? (svc.log ?? ["-- No entries --"]).join("\n") : shell.services.flatMap((s) => s.log ?? []).join("\n") || "-- No entries --");
    },
  },
  ...networkCommands,
};

function slice(i: Invocation, first: boolean): Result {
  const { values, rest } = parse(i.args, "n");
  const n = Math.abs(Number(values.n ?? 10));
  if (!Number.isFinite(n)) return fail(`${i.name}: invalid number of lines`);
  const files = inputs(i, rest);
  const out: string[] = [];
  for (const f of files) {
    if (f.error) return fail(`${i.name}: cannot open '${f.name}' for reading: ${f.error}`);
    if (files.length > 1) out.push(`==> ${f.name} <==`);
    out.push(...(first ? lines(f.text).slice(0, n) : n === 0 ? [] : lines(f.text).slice(-n)));
  }
  return ok(out.join("\n"));
}

function transfer({ args, shell, asRoot, name }: Invocation, move: boolean): Result {
  const { flags, rest } = parse(args);
  const dest = rest.pop();
  if (!dest || !rest.length) return fail(`${name}: missing file operand`);
  for (const src of rest) {
    const node = shell.node(src);
    if (!node) return fail(`${name}: cannot stat '${src}': No such file or directory`);
    if (!move && node.kind === "dir" && !flags.has("r") && !flags.has("R")) return fail(`${name}: -r not specified; omitting directory '${src}'`);
    if (!shell.reachable(src, asRoot) || (!move && !shell.allowed(node, 4, asRoot))) return fail(`${name}: cannot open '${src}' for reading: Permission denied`);
    const [srcDir, srcName] = VirtualFs.split(shell.resolve(src));
    let target = shell.resolve(dest);
    if (shell.fs.get(target)?.kind === "dir") target = VirtualFs.normalize("/", `${target}/${srcName}`, "/");
    if (`${target}/`.startsWith(`${shell.resolve(src)}/`)) return fail(`${name}: '${src}' and '${dest}' are the same file`);
    const [dirPath, base] = VirtualFs.split(target);
    const dir = shell.fs.get(dirPath);
    if (!dir || dir.kind !== "dir") return fail(`${name}: cannot create '${dest}': No such file or directory`);
    if (!shell.allowed(dir, 2, asRoot)) return fail(`${name}: cannot create '${dest}': Permission denied`);
    if (move) {
      const from = shell.fs.get(srcDir)!;
      if (!shell.allowed(from, 2, asRoot)) return fail(`mv: cannot move '${src}': Permission denied`);
      from.children.delete(srcName);
      dir.children.set(base, node);
    } else dir.children.set(base, shell.fs.clone(node, asRoot ? "root" : shell.user));
  }
  return ok();
}
