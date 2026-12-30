import type { Command, NetHost, Shell } from "./shell";

const ok = (out = "") => ({ out, code: 0 });
const fail = (err: string, code = 1) => ({ out: "", err, code });

const lookup = (shell: Shell, name: string) =>
  shell.config.dns && Object.hasOwn(shell.config.dns, name) ? shell.config.dns[name]! : [];

function findHost(shell: Shell, target: string): NetHost | undefined {
  const ip = lookup(shell, target).find((r) => r.type === "A")?.value ?? target;
  return shell.config.network?.find((h) => h.ip === ip || h.name === target);
}

/** Every network answer comes from the lab definition. Nothing here opens a socket. */
export const networkCommands: Record<string, Command> = {
  ip: {
    summary: "Show addresses and routes",
    usage: "ip addr | ip route",
    run: ({ args, shell }) => {
      const net = shell.config.ip ?? { address: "10.10.5.20", prefix: 24, gateway: "10.10.5.1", dns: "10.10.5.53" };
      if (args[0]?.startsWith("r")) return ok(`default via ${net.gateway} dev eth0\n${net.address.replace(/\d+$/, "0")}/${net.prefix} dev eth0 scope link src ${net.address}`);
      return ok(`1: lo: <LOOPBACK,UP>\n    inet 127.0.0.1/8 scope host lo\n2: eth0: <BROADCAST,MULTICAST,UP>\n    link/ether ${net.mac ?? "02:42:0a:0a:05:14"}\n    inet ${net.address}/${net.prefix} scope global eth0`);
    },
  },
  ss: {
    summary: "List sockets",
    usage: "ss [-tulpn]",
    run: ({ args, shell }) => {
      const onlyListen = args.some((a) => a.startsWith("-") && a.includes("l"));
      const rows = (shell.config.sockets ?? []).filter((s) => (s.pid === undefined || shell.processes.some((p) => p.pid === s.pid)) && (!onlyListen || s.state === "LISTEN" || s.state === "UNCONN"));
      return ok([
        "Netid  State   Local Address:Port    Peer Address:Port    Process",
        ...rows.map((s) => {
          const p = shell.processes.find((x) => x.pid === s.pid);
          return `${s.proto.padEnd(6)} ${s.state.padEnd(7)} ${s.local.padEnd(21)} ${(s.remote ?? "0.0.0.0:*").padEnd(20)} ${p ? `users:(("${p.name}",pid=${p.pid}))` : ""}`.trimEnd();
        }),
      ].join("\n"));
    },
  },
  ping: {
    summary: "Check whether a simulated host answers",
    usage: "ping [-c count] host",
    run: ({ args, shell }) => {
      const target = args.filter((a, i) => !a.startsWith("-") && args[i - 1] !== "-c")[0];
      if (!target) return fail("ping: usage: ping [-c count] host");
      const host = findHost(shell, target);
      if (!host && !/^\d+\.\d+\.\d+\.\d+$/.test(target)) return fail(`ping: ${target}: Name or service not known`, 2);
      if (!host || host.up === false) return fail(`PING ${target}\n3 packets transmitted, 0 received, 100% packet loss`);
      return ok(`PING ${target} (${host.ip})\n64 bytes from ${host.ip}: icmp_seq=1 ttl=64 time=0.41 ms\n64 bytes from ${host.ip}: icmp_seq=2 ttl=64 time=0.38 ms\n64 bytes from ${host.ip}: icmp_seq=3 ttl=64 time=0.40 ms\n\n3 packets transmitted, 3 received, 0% packet loss`);
    },
  },
  dig: {
    summary: "Query simulated DNS records",
    usage: "dig [+short] name [type]",
    run: ({ args, shell }) => {
      const short = args.includes("+short");
      const [name, type = "A"] = args.filter((a) => !a.startsWith("+") && !a.startsWith("@"));
      if (!name) return fail("usage: dig [+short] name [type]");
      const records = lookup(shell, name).filter((r) => r.type === type.toUpperCase() || type.toUpperCase() === "ANY");
      if (short) return ok(records.map((r) => r.value).join("\n"));
      const known = lookup(shell, name).length > 0;
      return ok([
        `;; ->>HEADER<<- opcode: QUERY, status: ${known ? "NOERROR" : "NXDOMAIN"}`,
        ";; QUESTION SECTION:", `;${name}.\t\tIN\t${type.toUpperCase()}`,
        ...(records.length ? ["", ";; ANSWER SECTION:", ...records.map((r) => `${name}.\t300\tIN\t${r.type}\t${r.value}`)] : []),
      ].join("\n"));
    },
  },
  nslookup: {
    summary: "Look up a simulated name",
    usage: "nslookup name",
    run: ({ args, shell }) => {
      const name = args[0];
      if (!name) return fail("usage: nslookup name");
      const a = lookup(shell, name).filter((r) => r.type === "A");
      const server = shell.config.ip?.dns ?? "10.10.5.53";
      return a.length ? ok(`Server:  ${server}\n\nName:    ${name}\n${a.map((r) => `Address: ${r.value}`).join("\n")}`) : fail(`Server:  ${server}\n\n** server can't find ${name}: NXDOMAIN`);
    },
  },
  nmap: {
    summary: "Scan hosts that exist only inside this lab",
    usage: "nmap [-sV] [-sn] [-p PORTS] target",
    run: ({ args, shell }) => {
      const target = args.filter((a, i) => !a.startsWith("-") && args[i - 1] !== "-p").at(-1);
      if (!target) return fail("nmap: no target given. Usage: nmap [-sV] [-sn] [-p PORTS] target");
      const network = shell.config.network ?? [];
      const cidr = /^(\d+\.\d+\.\d+)\.\d+\/24$/.exec(target);
      const hosts = cidr ? network.filter((h) => h.ip.startsWith(`${cidr[1]}.`)) : [findHost(shell, target)].filter((h) => h !== undefined);
      if (!hosts.length) return ok(`Starting Nmap (simulated)\nNote: ${target} is outside this lab. The simulator only knows the lab network.\nNmap done: 0 hosts up`);
      const pIndex = args.findIndex((a) => a.startsWith("-p"));
      const portSpec = pIndex < 0 ? null : args[pIndex]!.length > 2 ? args[pIndex]!.slice(2) : (args[pIndex + 1] ?? "");
      const inSpec = (port: number) => portSpec === null ? port <= 10_000 : portSpec === "-" || portSpec.split(",").some((part) => { const [a, b] = part.split("-").map(Number); return b ? port >= a! && port <= b : port === a; });
      const up = hosts.filter((h) => h.up !== false);
      const versions = args.some((a) => a === "-sV" || a === "-A");
      const out = ["Starting Nmap (simulated)"];
      for (const h of up) {
        out.push(`\nNmap scan report for ${h.name ? `${h.name} (${h.ip})` : h.ip}`, "Host is up (0.00042s latency).");
        if (args.includes("-sn")) continue;
        const open = (h.ports ?? []).filter((p) => inSpec(p.port));
        out.push(open.length ? `PORT      STATE SERVICE${versions ? "      VERSION" : ""}` : `All scanned ports are ${h.filtered ? "filtered" : "closed"}`);
        for (const p of open) out.push(`${`${p.port}/tcp`.padEnd(9)} open  ${versions ? `${p.service.padEnd(12)} ${p.version ?? ""}`.trimEnd() : p.service}`);
      }
      out.push(`\nNmap done: ${cidr ? 256 : hosts.length} IP address${cidr ? "es" : ""} (${up.length} host${up.length === 1 ? "" : "s"} up) scanned`);
      return ok(out.join("\n"));
    },
  },
};
