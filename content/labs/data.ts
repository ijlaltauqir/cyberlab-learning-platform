import type { Row } from "@/lib/sim/filter";

/** Deterministic noise, so every learner and every test sees the same evidence. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, items: T[]): T => items[Math.floor(r() * items.length)]!;
const pad = (n: number, l = 2) => String(n).padStart(l, "0");
export const clock = (seconds: number) => `${pad(Math.floor(seconds / 3600) % 24)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(Math.floor(seconds) % 60)}`;

/* ---------- Packet capture ---------- */
export const packets: Row[] = (() => {
  const r = rng(11);
  const rows: { t: number; row: Row }[] = [];
  const add = (t: number, row: Row) => rows.push({ t, row });
  const tcp = (t: number, src: string, sp: number, dst: string, dp: number, flags: string, length = 60, protocol = "TCP", info?: string) =>
    add(t, { "ip.src": src, "ip.dst": dst, protocol, srcport: sp, dstport: dp, flags, length, query: "", info: info ?? `${sp} > ${dp} [${flags}]` });

  const sites = ["mail.harbour.example", "intranet.harbour.example", "news.example", "maps.example", "updates.example"];
  for (let i = 0; i < 16; i++) {
    const host = `10.0.5.${pick(r, [12, 23, 31, 44])}`;
    const t = 1 + i * 0.9 + r() * 0.3;
    const site = pick(r, sites);
    const sp = 50000 + Math.floor(r() * 9000);
    const dst = `198.51.100.${10 + sites.indexOf(site)}`;
    add(t, { "ip.src": host, "ip.dst": "10.0.5.53", protocol: "DNS", srcport: sp, dstport: 53, flags: "", length: 74, query: site, info: `Standard query A ${site}` });
    add(t + 0.01, { "ip.src": "10.0.5.53", "ip.dst": host, protocol: "DNS", srcport: 53, dstport: sp, flags: "", length: 90, query: site, info: `Standard query response A ${site} A ${dst}` });
    tcp(t + 0.02, host, sp, dst, 443, "SYN");
    tcp(t + 0.04, dst, 443, host, sp, "SYN, ACK");
    tcp(t + 0.05, host, sp, dst, 443, "ACK");
    tcp(t + 0.06, host, sp, dst, 443, "PSH, ACK", 571, "TLS", `Client Hello (SNI=${site})`);
  }
  const probed = [21, 22, 23, 25, 53, 80, 110, 139, 143, 443, 445, 993, 1433, 3306, 3389, 5432, 5900, 6379, 8080, 8443];
  probed.forEach((port, i) => {
    const t = 7 + i * 0.04;
    tcp(t, "10.0.5.66", 41000 + i, "10.0.9.10", port, "SYN");
    tcp(t + 0.002, "10.0.9.10", port, "10.0.5.66", 41000 + i, port === 22 || port === 443 ? "SYN, ACK" : "RST, ACK");
  });
  for (let i = 0; i < 18; i++) {
    const label = Array.from({ length: 38 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");
    const query = `${label}.x.cdn-metrics.example`;
    const t = 4 + i * 0.6;
    add(t, { "ip.src": "10.0.5.31", "ip.dst": "10.0.5.53", protocol: "DNS", srcport: 52000 + i, dstport: 53, flags: "", length: 122, query, info: `Standard query TXT ${query}` });
    add(t + 0.05, { "ip.src": "10.0.5.53", "ip.dst": "10.0.5.31", protocol: "DNS", srcport: 53, dstport: 52000 + i, flags: "", length: 188, query, info: "Standard query response TXT" });
  }
  tcp(9.5, "10.0.5.12", 50311, "10.0.9.20", 80, "PSH, ACK", 412, "HTTP", "GET /status HTTP/1.1");
  tcp(9.52, "10.0.9.20", 80, "10.0.5.12", 50311, "PSH, ACK", 230, "HTTP", "HTTP/1.1 200 OK (text/plain)");
  return rows.sort((a, b) => a.t - b.t).map(({ t, row }, i) => ({ no: i + 1, time: t.toFixed(3), ...row }));
})();

/* ---------- SSH log with a successful brute force ---------- */
export const authLog: string = (() => {
  const r = rng(29);
  const lines: [number, string][] = [];
  let pid = 4100;
  const users = ["root", "admin", "test", "oracle", "ubuntu", "deploy", "git", "postgres"];
  const failed = (t: number, ip: string, user: string) => lines.push([t, `sshd[${pid++}]: Failed password for ${["admin", "test", "oracle", "ubuntu"].includes(user) ? "invalid user " : ""}${user} from ${ip} port ${40000 + Math.floor(r() * 20000)} ssh2`]);
  for (let i = 0; i < 34; i++) failed(7200 + i * 3 + Math.floor(r() * 2), "203.0.113.50", i > 24 ? "deploy" : pick(r, users));
  for (let i = 0; i < 9; i++) failed(3000 + i * 1300, "198.51.100.7", pick(r, users));
  for (let i = 0; i < 4; i++) failed(2000 + i * 5000, "192.0.2.88", "root");
  lines.push([7321, `sshd[${pid++}]: Accepted password for deploy from 203.0.113.50 port 51902 ssh2`]);
  lines.push([7380, "sudo:   deploy : TTY=pts/0 ; PWD=/home/deploy ; USER=root ; COMMAND=/usr/sbin/useradd -m -G sudo sysupdate"]);
  lines.push([7381, "useradd[4490]: new user: name=sysupdate, UID=1003, GID=1003, home=/home/sysupdate, shell=/bin/bash"]);
  lines.push([28800, "sshd[5011]: Accepted publickey for amira from 10.0.5.12 port 50110 ssh2"]);
  lines.push([28860, "sudo:    amira : TTY=pts/1 ; PWD=/home/amira ; USER=root ; COMMAND=/usr/bin/systemctl restart nginx"]);
  lines.push([31000, "sshd[5077]: Failed password for amira from 10.0.5.12 port 50233 ssh2"]);
  lines.push([31006, "sshd[5077]: Accepted password for amira from 10.0.5.12 port 50233 ssh2"]);
  return `${lines.sort(([a], [b]) => a - b).map(([t, l]) => `Mar 03 ${clock(t)} web1 ${l}`).join("\n")}\n`;
})();

/* ---------- Windows security events ---------- */
export const windowsEvents: Row[] = (() => {
  const r = rng(47);
  const rows: { t: number; row: Row }[] = [];
  const add = (t: number, event_id: number, user: string, host: string, source: string, logon_type: number | "", detail: string) =>
    rows.push({ t, row: { event_id, user, host, source, logon_type, detail } });
  const staff: [string, string][] = [["amira", "10.0.5.12"], ["jonas", "10.0.5.23"], ["lena", "10.0.5.44"], ["priya", "10.0.5.51"]];
  for (let i = 0; i < 26; i++) {
    const [user, ip] = pick(r, staff);
    const t = 25200 + Math.floor(r() * 30000);
    add(t, 4624, user, pick(r, ["FILE-02", "APP-01", "MAIL-01"]), ip, 3, "Logon succeeded");
    if (r() > 0.6) add(t + 600, 4634, user, "FILE-02", ip, 3, "Logoff");
  }
  for (let i = 0; i < 4; i++) add(26000 + i * 7000, 4625, pick(r, staff)[0], "MAIL-01", "10.0.5.44", 3, "Unknown user name or bad password");
  for (let i = 0; i < 6; i++) add(3600 + i * 3600, 4624, "svc_monitor", "APP-01", "10.0.4.9", 3, "Logon succeeded");
  for (let i = 0; i < 34; i++) add(7860 + i * 3, 4625, "svc_backup", "FILE-02", "10.0.8.77", 3, "Unknown user name or bad password");
  add(7981, 4624, "svc_backup", "FILE-02", "10.0.8.77", 3, "Logon succeeded");
  add(8042, 4672, "svc_backup", "FILE-02", "10.0.8.77", "", "Special privileges assigned to new logon");
  add(8160, 4720, "svc_backup", "FILE-02", "10.0.8.77", "", "User account created: helpdesk2");
  add(8171, 4732, "svc_backup", "FILE-02", "10.0.8.77", "", "Member helpdesk2 added to group Administrators");
  add(8290, 4624, "helpdesk2", "FILE-02", "10.0.8.77", 10, "Logon succeeded");
  add(8344, 4688, "helpdesk2", "FILE-02", "", "", "Process created: robocopy.exe D:\\Finance \\\\10.0.8.77\\out /E");
  add(8400, 1102, "helpdesk2", "FILE-02", "", "", "The audit log was cleared");
  return rows.sort((a, b) => a.t - b.t).map(({ t, row }) => ({ time: `2026-03-03 ${clock(t)}`, ...row }));
})();

/* ---------- Outbound connections with one beacon ---------- */
export const connections: Row[] = (() => {
  const r = rng(83);
  const rows: { t: number; row: Row }[] = [];
  const names: [string, string][] = [["198.51.100.14", "updates.example"], ["198.51.100.21", "mail.example"], ["198.51.100.30", "video.example"], ["198.51.100.44", "news.example"], ["203.0.113.140", "chat.example"]];
  const hosts = ["10.0.5.12", "10.0.5.23", "10.0.5.44", "10.0.5.51", "10.0.5.60"];
  for (let i = 0; i < 90; i++) {
    const [dst, domain] = pick(r, names);
    rows.push({ t: 32400 + Math.floor(r() * 7200), row: { src: pick(r, hosts), dst, domain, port: 443, bytes_out: 800 + Math.floor(r() * 90000), bytes_in: 2000 + Math.floor(r() * 900000) } });
  }
  for (let i = 0; i < 24; i++) rows.push({ t: 32460 + i * 300, row: { src: "10.0.5.51", dst: "192.0.2.61", domain: "static-assets.example", port: 443, bytes_out: 412, bytes_in: 208 } });
  for (let i = 0; i < 12; i++) rows.push({ t: 32500 + i * 600, row: { src: "10.0.5.60", dst: "198.51.100.14", domain: "updates.example", port: 443, bytes_out: 640, bytes_in: 350 } });
  rows.push({ t: 37290, row: { src: "10.0.5.51", dst: "192.0.2.61", domain: "static-assets.example", port: 443, bytes_out: 48211904, bytes_in: 1022 } });
  return rows.sort((a, b) => a.t - b.t).map(({ t, row }) => ({ time: clock(t), ...row }));
})();

/* ---------- Cloud audit log after a leaked key ---------- */
export const cloudEvents: Row[] = (() => {
  const r = rng(131);
  const rows: { t: number; row: Row }[] = [];
  const add = (t: number, identity: string, source: string, region: string, event: string, resource: string, result = "Success") => rows.push({ t, row: { identity, source, region, event, resource, result } });
  for (let i = 0; i < 30; i++) add(21600 + Math.floor(r() * 30000), "role/web-app", "10.8.1.14", "eu-west-1", pick(r, ["GetObject", "PutObject"]), "acme-uploads");
  for (let i = 0; i < 10; i++) add(28800 + Math.floor(r() * 20000), "user/jonas", "192.0.2.10", "eu-west-1", pick(r, ["DescribeInstances", "GetMetricData", "ListBuckets"]), "-");
  for (let i = 0; i < 6; i++) add(22000 + i * 3600, "user/ci-deploy", "192.0.2.200", "eu-west-1", "UpdateFunctionCode", "orders-api");
  const evil = "203.0.113.9";
  add(44100, "user/ci-deploy", evil, "us-east-1", "GetCallerIdentity", "-");
  add(44112, "user/ci-deploy", evil, "us-east-1", "ListBuckets", "-");
  add(44130, "user/ci-deploy", evil, "us-east-1", "CreateUser", "support-temp", "AccessDenied");
  add(44141, "user/ci-deploy", evil, "us-east-1", "CreateAccessKey", "ci-deploy");
  for (let i = 0; i < 14; i++) add(44200 + i * 4, "user/ci-deploy", evil, "eu-west-1", "GetObject", "acme-customer-exports");
  add(44300, "user/ci-deploy", evil, "ap-southeast-2", "RunInstances", "g5.12xlarge", "AccessDenied");
  add(44320, "user/ci-deploy", evil, "eu-west-1", "StopLogging", "org-trail", "AccessDenied");
  return rows.sort((a, b) => a.t - b.t).map(({ t, row }) => ({ time: clock(t), ...row }));
})();

/* ---------- Labelled events for detection tuning ---------- */
export const processEvents: Row[] = (() => {
  const r = rng(211);
  const rows: Row[] = [];
  const add = (parent: string, process: string, args: string, user: string, signed: string, verdict: string) => rows.push({ host: `PC-${pad(1 + Math.floor(r() * 40))}`, parent, process, args, user, signed, verdict });
  for (let i = 0; i < 40; i++) add("explorer.exe", pick(r, ["excel.exe", "chrome.exe", "outlook.exe", "notepad.exe"]), "-", pick(r, ["amira", "jonas", "lena", "priya"]), "yes", "benign");
  for (let i = 0; i < 18; i++) add("ccmexec.exe", "powershell.exe", "-File C:\\Deploy\\inventory.ps1", "SYSTEM", "yes", "benign");
  for (let i = 0; i < 9; i++) add("explorer.exe", "powershell.exe", "-NoExit", pick(r, ["admin.jonas", "admin.priya"]), "yes", "benign");
  for (let i = 0; i < 3; i++) add("ccmexec.exe", "powershell.exe", "-enc UABhAHQAYwBo", "SYSTEM", "yes", "benign");
  add("winword.exe", "powershell.exe", "-nop -w hidden -enc SQBFAFgA", "lena", "yes", "malicious");
  add("winword.exe", "powershell.exe", "-nop -w hidden -enc SQBFAFgA", "amira", "yes", "malicious");
  add("excel.exe", "powershell.exe", "-w hidden -enc JABjAGwAaQ", "priya", "yes", "malicious");
  add("outlook.exe", "powershell.exe", "-enc SQBFAFgAIAAo", "jonas", "yes", "malicious");
  return rows.map((row) => [r(), row] as const).sort(([a], [b]) => a - b).map(([, row], i) => ({ id: i + 1, ...row }));
})();

/* ---------- Accounts for an access review ---------- */
export const accounts: Row[] = [
  { account: "a.haddad", person: "Amira Haddad", team: "Finance", roles: "finance-read, finance-write", mfa: "yes", last_login: "2026-03-02", employed: "yes" },
  { account: "j.lindqvist", person: "Jonas Lindqvist", team: "IT", roles: "helpdesk, laptop-admin", mfa: "yes", last_login: "2026-03-03", employed: "yes" },
  { account: "p.nair", person: "Priya Nair", team: "IT", roles: "domain-admin", mfa: "no", last_login: "2026-03-03", employed: "yes" },
  { account: "l.moreau", person: "Lena Moreau", team: "Marketing", roles: "web-editor, prod-db-admin", mfa: "yes", last_login: "2026-03-01", employed: "yes" },
  { account: "t.brandt", person: "Tomas Brandt", team: "Finance", roles: "payments-create, payments-approve", mfa: "yes", last_login: "2026-03-02", employed: "yes" },
  { account: "r.okafor", person: "Ruth Okafor", team: "HR", roles: "hr-read, hr-write", mfa: "yes", last_login: "2026-02-27", employed: "yes" },
  { account: "d.weiss", person: "Daniel Weiss", team: "Sales", roles: "crm-user, vpn", mfa: "yes", last_login: "2026-02-28", employed: "no, left 2026-01-31" },
  { account: "m.costa", person: "Marta Costa", team: "Finance", roles: "finance-read", mfa: "yes", last_login: "2026-03-03", employed: "yes" },
  { account: "svc_report", person: "Service account", team: "IT", roles: "finance-read", mfa: "n/a", last_login: "2026-03-03", employed: "n/a" },
  { account: "k.ito", person: "Kenji Ito", team: "Marketing", roles: "web-editor", mfa: "yes", last_login: "2026-03-02", employed: "yes" },
];
