import type { Command, Result, Shell } from "./shell";
import type { Node } from "./fs";
import { VirtualFs } from "./fs";
import { networkCommands } from "./network";

const ok = (out = ""): Result => ({ out, code: 0 });
const fail = (err: string, code = 1): Result => ({ out: "", err, code });
const rows = (text: string) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));

function dir(shell: Shell, path: string, all: boolean, recursive: boolean): Result {
  const node = shell.node(path);
  if (!node) return fail("File Not Found");
  const out: string[] = [];
  const list = (full: string, d: Node) => {
    out.push(` Directory of ${shell.display(full)}`, "");
    const entries = [...d.children.entries()].filter(([n]) => all || !n.startsWith(".")).sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
    for (const [name, child] of entries) out.push(`${child.mtime.padEnd(14)} ${child.kind === "dir" ? "<DIR>".padEnd(12) : String(child.content.length).padStart(12)} ${name}`);
    out.push(`${String(entries.filter(([, c]) => c.kind === "file").length).padStart(16)} File(s)`, "");
    if (recursive) for (const [name, child] of entries) if (child.kind === "dir") list(`${full === "/" ? "" : full}/${name}`, child);
  };
  if (node.kind === "file") out.push(`${node.mtime.padEnd(14)} ${String(node.content.length).padStart(12)} ${path}`);
  else list(shell.resolve(path), node);
  return ok(out.join("\n").trimEnd());
}

export const windowsCommands: Record<string, Command> = {
  help: {
    summary: "List the commands this simulator supports",
    usage: "help [command]",
    run: ({ args, shell }) => {
      const key = args[0]?.toLowerCase();
      const one = key && Object.hasOwn(shell.commands, key) ? shell.commands[key] : undefined;
      if (one) return ok(`${one.usage}\n  ${one.summary}`);
      return ok(["Supported commands:", ...Object.entries(shell.commands).sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, c]) => `  ${n.padEnd(12)} ${c.summary}`)].join("\n"));
    },
  },
  cd: {
    summary: "Show or change the current directory",
    usage: "cd [directory]",
    run: ({ args, shell }) => {
      const target = args.filter((a) => a.toLowerCase() !== "/d").join(" ");
      if (!target) return ok(shell.display(shell.cwd));
      const node = shell.node(target);
      if (!node || node.kind !== "dir") return fail("The system cannot find the path specified.");
      shell.cwd = shell.resolve(target);
      return ok();
    },
  },
  dir: {
    summary: "List directory contents",
    usage: "dir [path] [/a] [/s]",
    run: ({ args, shell }) => {
      const flags = args.filter((a) => a.startsWith("/")).map((a) => a.toLowerCase());
      return dir(shell, args.filter((a) => !a.startsWith("/")).join(" ") || ".", flags.some((f) => f.startsWith("/a")), flags.includes("/s"));
    },
  },
  type: { summary: "Print a file", usage: "type file", run: ({ args, shell }) => (args.length ? ok(shell.read(args.join(" ")).replace(/\n$/, "")) : fail("The syntax of the command is incorrect.")) },
  echo: { summary: "Print text", usage: "echo text", run: ({ args }) => ok(args.join(" ")) },
  cls: { summary: "Clear the screen", usage: "cls", run: () => ok() },
  whoami: {
    summary: "Show the current user and groups",
    usage: "whoami [/groups]",
    run: ({ args, shell }) => ok(args[0]?.toLowerCase() === "/groups" ? ["GROUP INFORMATION", ...(shell.config.groups ?? ["Users"]).map((g) => `BUILTIN\\${g}`)].join("\n") : `${shell.config.host.toLowerCase()}\\${shell.user}`),
  },
  hostname: { summary: "Show the machine name", usage: "hostname", run: ({ shell }) => ok(shell.config.host) },
  systeminfo: {
    summary: "Show operating system details",
    usage: "systeminfo",
    run: ({ shell }) => ok(`Host Name:                 ${shell.config.host}\nOS Name:                   Microsoft Windows 11 Pro\nOS Version:                10.0.26100 N/A Build 26100\nSystem Type:               x64-based PC\nTotal Physical Memory:     16,192 MB\nDomain:                    WORKGROUP`),
  },
  ipconfig: {
    summary: "Show network configuration",
    usage: "ipconfig [/all]",
    run: ({ args, shell }) => {
      const n = shell.config.ip ?? { address: "10.10.5.41", prefix: 24, gateway: "10.10.5.1", dns: "10.10.5.53" };
      const all = args[0]?.toLowerCase() === "/all";
      return ok(["Windows IP Configuration", "", "Ethernet adapter Ethernet:", "", ...(all ? [`   Physical Address. . . . . . . . . : ${n.mac ?? "02-42-0A-0A-05-29"}`] : []), `   IPv4 Address. . . . . . . . . . . : ${n.address}`, "   Subnet Mask . . . . . . . . . . . : 255.255.255.0", `   Default Gateway . . . . . . . . . : ${n.gateway}`, ...(all ? [`   DNS Servers . . . . . . . . . . . : ${n.dns}`] : [])].join("\n"));
    },
  },
  tasklist: {
    summary: "List processes",
    usage: "tasklist [/v] [/svc]",
    run: ({ args, shell }) => {
      const flag = args[0]?.toLowerCase();
      const extra = flag === "/v" ? "User" : flag === "/svc" ? "Services" : "Mem Usage";
      return ok([`Image Name                     PID ${extra}`, "========================= ======== ============", ...shell.processes.map((p) => `${p.name.padEnd(25)} ${String(p.pid).padStart(8)} ${flag === "/v" ? p.user : flag === "/svc" ? (p.service ?? "N/A") : (p.mem ?? "8,120 K")}`)].join("\n"));
    },
  },
  wmic: {
    summary: "Show process command lines (simplified)",
    usage: "wmic process get name,processid,parentprocessid,commandline",
    run: ({ args, shell }) => (args[0]?.toLowerCase() === "process" ? ok(["CommandLine                                                  Name             ParentProcessId  ProcessId", ...shell.processes.map((p) => `${p.command.padEnd(60)} ${p.name.padEnd(16)} ${String(p.ppid ?? 0).padEnd(16)} ${p.pid}`)].join("\n")) : fail("Only 'wmic process' is supported here.")),
  },
  taskkill: {
    summary: "Stop a process",
    usage: "taskkill /PID number [/F]",
    run: ({ args, shell }) => {
      const pid = args[args.findIndex((a) => a.toLowerCase() === "/pid") + 1];
      const p = shell.processes.find((x) => String(x.pid) === pid);
      if (!p) return fail(`ERROR: The process "${pid ?? ""}" not found.`);
      shell.processes = shell.processes.filter((x) => x !== p);
      return ok(`SUCCESS: The process with PID ${p.pid} has been terminated.`);
    },
  },
  netstat: {
    summary: "List connections and listening ports",
    usage: "netstat -ano",
    run: ({ shell }) => ok(["  Proto  Local Address          Foreign Address        State           PID", ...(shell.config.sockets ?? []).filter((s) => s.pid === undefined || shell.processes.some((p) => p.pid === s.pid)).map((s) => `  ${s.proto.toUpperCase().padEnd(6)} ${s.local.padEnd(22)} ${(s.remote ?? "0.0.0.0:0").padEnd(22)} ${s.state.padEnd(15)} ${s.pid ?? 0}`)].join("\n")),
  },
  findstr: {
    summary: "Search for text in a file or in piped output",
    usage: "findstr [/i] [/n] text [file]",
    run: ({ args, shell, stdin }) => {
      const flags = args.filter((a) => a.startsWith("/")).map((a) => a.toLowerCase());
      const [needle = "", ...files] = args.filter((a) => !a.startsWith("/"));
      const fold = (s: string) => (flags.includes("/i") ? s.toLowerCase() : s);
      const text = files.length ? shell.read(files.join(" ")) : stdin;
      const found = rows(text).flatMap((l, i) => (fold(l).includes(fold(needle)) ? [flags.includes("/n") ? `${i + 1}:${l}` : l] : []));
      return { out: found.join("\n"), code: found.length ? 0 : 1 };
    },
  },
  net: {
    summary: "Show local users and groups",
    usage: "net user [name] | net localgroup [group]",
    run: ({ args, shell }) => {
      const users = shell.config.users ?? [];
      const what = args[0]?.toLowerCase();
      if (what === "user" && args[1]) {
        const u = users.find((x) => x.name.toLowerCase() === args[1]!.toLowerCase());
        return u ? ok(`User name                    ${u.name}\nComment                      ${u.note ?? ""}\nLast logon                   ${u.lastLogon ?? "Never"}\nLocal Group Memberships      ${u.groups.map((g) => `*${g}`).join(" ")}`) : fail("The user name could not be found.");
      }
      if (what === "user") return ok(`User accounts for \\\\${shell.config.host}\n\n${users.map((u) => u.name).join("\n")}`);
      if (what === "localgroup" && args[1]) return ok(`Alias name     ${args[1]}\n\nMembers\n${users.filter((u) => u.groups.some((g) => g.toLowerCase() === args[1]!.toLowerCase())).map((u) => u.name).join("\n")}`);
      if (what === "localgroup") return ok([...new Set(users.flatMap((u) => u.groups))].map((g) => `*${g}`).join("\n"));
      return fail("Usage: net user [name] | net localgroup [group]");
    },
  },
  sc: {
    summary: "Query services",
    usage: "sc query [name]",
    run: ({ args, shell }) => {
      const list = shell.services.filter((s) => !args[1] || s.name.toLowerCase() === args[1].toLowerCase());
      return list.length ? ok(list.map((s) => `SERVICE_NAME: ${s.name}\n        DISPLAY_NAME : ${s.description}\n        STATE        : ${s.active ? "4  RUNNING" : "1  STOPPED"}`).join("\n\n")) : fail("The specified service does not exist as an installed service.");
    },
  },
  mkdir: {
    summary: "Create a directory",
    usage: "mkdir name",
    run: ({ args, shell }) => {
      const full = shell.resolve(args.join(" "));
      const [parent, name] = VirtualFs.split(full);
      const d = shell.fs.get(parent, true);
      if (!args.length || !d || d.kind !== "dir") return fail("The system cannot find the path specified.");
      if (shell.fs.get(full, true)) return fail(`A subdirectory or file ${args.join(" ")} already exists.`);
      d.children.set(name, shell.fs.node("dir", shell.user));
      return ok();
    },
  },
  del: {
    summary: "Delete a file",
    usage: "del file",
    run: ({ args, shell }) => {
      const full = shell.resolve(args.join(" "));
      const node = shell.fs.get(full, true);
      if (!args.length || !node || node.kind === "dir") return fail(`Could Not Find ${shell.display(full)}`);
      const parent = shell.fs.get(VirtualFs.split(full)[0], true)!;
      for (const [n, c] of parent.children) if (c === node) parent.children.delete(n);
      return ok();
    },
  },
  ping: networkCommands.ping!,
  nslookup: networkCommands.nslookup!,
};
