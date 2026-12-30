export type FileSpec =
  | string
  | { content?: string; dir?: true; mode?: number; owner?: string; group?: string; mtime?: string };

export type FsSpec = Record<string, FileSpec>;

export type Node = {
  kind: "file" | "dir";
  content: string;
  children: Map<string, Node>;
  mode: number;
  owner: string;
  group: string;
  mtime: string;
};

const DEFAULT_MTIME = "Jan 12 09:14";
const MAX_NODES = 600;
export const MAX_FILE = 64 * 1024;

export class FsError extends Error {}

export class VirtualFs {
  root: Node;
  private count = 0;

  constructor(spec: FsSpec, private defaults: { owner: string; home: string }) {
    this.root = this.node("dir", "root");
    for (const [path, raw] of Object.entries(spec)) {
      const entry = typeof raw === "string" ? { content: raw } : raw;
      const owner = entry.owner ?? (path.startsWith(defaults.home) ? defaults.owner : "root");
      const kind = entry.dir ? "dir" : "file";
      const parts = path.split("/").filter(Boolean);
      const name = parts.pop();
      if (!name) continue;
      let dir = this.root;
      let walked = "";
      for (const part of parts) {
        walked += `/${part}`;
        let next = dir.children.get(part);
        if (!next) {
          next = this.node("dir", walked.startsWith(defaults.home) ? defaults.owner : "root");
          dir.children.set(part, next);
        }
        dir = next;
      }
      const existing = dir.children.get(name);
      const node = existing ?? this.node(kind, owner);
      node.owner = owner;
      node.group = entry.group ?? owner;
      node.content = entry.content ?? "";
      node.mode = entry.mode ?? (kind === "dir" ? 0o755 : 0o644);
      node.mtime = entry.mtime ?? DEFAULT_MTIME;
      dir.children.set(name, node);
    }
  }

  node(kind: "file" | "dir", owner: string): Node {
    if (++this.count > MAX_NODES) throw new FsError("No space left on device");
    return {
      kind, content: "", children: new Map(), mode: kind === "dir" ? 0o755 : 0o644,
      owner, group: owner, mtime: DEFAULT_MTIME,
    };
  }

  static normalize(cwd: string, path: string, home: string): string {
    const full = path === "~" ? home : path.startsWith("~/") ? home + path.slice(1) : path.startsWith("/") ? path : `${cwd}/${path}`;
    const out: string[] = [];
    for (const part of full.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") out.pop();
      else out.push(part);
    }
    return `/${out.join("/")}`;
  }

  get(path: string, caseInsensitive = false): Node | null {
    let node = this.root;
    for (const part of path.split("/").filter(Boolean)) {
      if (node.kind !== "dir") return null;
      let next = node.children.get(part);
      if (!next && caseInsensitive) {
        for (const [name, child] of node.children) if (name.toLowerCase() === part.toLowerCase()) next = child;
      }
      if (!next) return null;
      node = next;
    }
    return node;
  }

  static split(path: string): [string, string] {
    const i = path.lastIndexOf("/");
    return [i <= 0 ? "/" : path.slice(0, i), path.slice(i + 1)];
  }

  *walk(path: string): Generator<[string, Node]> {
    const node = this.get(path);
    if (!node) return;
    const stack: [string, Node][] = [[path, node]];
    while (stack.length) {
      const [p, n] = stack.pop()!;
      yield [p, n];
      const names = [...n.children.keys()].sort().reverse();
      for (const name of names) stack.push([p === "/" ? `/${name}` : `${p}/${name}`, n.children.get(name)!]);
    }
  }

  clone(node: Node, owner: string): Node {
    const copy = this.node(node.kind, owner);
    copy.content = node.content;
    copy.mode = node.mode & 0o777;
    for (const [name, child] of node.children) copy.children.set(name, this.clone(child, owner));
    return copy;
  }
}

export function modeString(node: Node): string {
  const bits = "rwxrwxrwx".split("").map((ch, i) => (node.mode & (1 << (8 - i)) ? ch : "-"));
  if (node.mode & 0o4000) bits[2] = bits[2] === "x" ? "s" : "S";
  if (node.mode & 0o2000) bits[5] = bits[5] === "x" ? "s" : "S";
  if (node.mode & 0o1000) bits[8] = bits[8] === "x" ? "t" : "T";
  return (node.kind === "dir" ? "d" : "-") + bits.join("");
}
