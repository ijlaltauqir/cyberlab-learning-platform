import { describe, expect, it } from "vitest";
import { labs } from "@content/labs";
import { runFilter } from "@/lib/sim/filter";
import { gradeTask, type Submission } from "@/lib/sim/grade";
import { publicTask, type Lab } from "@/lib/sim/lab";
import { Shell } from "@/lib/sim/shell";

const lab = (slug: string): Lab => labs.find((l) => l.slug === slug)!;

/** One honest solution per state-based task, exactly as a learner would send it. */
const goals: Record<string, Record<string, Submission>> = {
  "linux-first-steps": { folder: { transcript: ["mkdir inbox"] } },
  "windows-workstation-check": { stop: { transcript: ["taskkill /PID 5932 /F"] } },
  "permission-repair": {
    key: { transcript: ["chmod 600 ~/.ssh/id_ed25519"] },
    payroll: { transcript: ["sudo chmod 640 /srv/finance/payroll.csv"] },
    strip: { transcript: ["sudo chmod u-s /usr/local/bin/logview"] },
  },
  "broken-invoices": {
    idor: { requests: [{ method: "GET", path: "/api/invoices/1043" }] },
    blocked: { requests: [{ method: "GET", path: "/api/invoices/1043", fixed: true }] },
  },
  "login-bypass": {
    error: { requests: [{ method: "POST", path: "/login", body: "email='&password=x" }] },
    bypass: { requests: [{ method: "POST", path: "/login", body: "email=' OR 1=1 -- &password=x" }] },
    blocked: { requests: [{ method: "POST", path: "/login", body: "email=' OR 1=1 -- &password=x", fixed: true }] },
  },
  "comment-wall": {
    xss: { requests: [{ method: "POST", path: "/comments", body: "text=<script>alert(1)</script>" }, { method: "GET", path: "/comments" }] },
    blocked: { requests: [{ method: "POST", path: "/comments", body: "text=<img src=x onerror=alert(1)>" }, { method: "GET", path: "/comments", fixed: true }] },
  },
  "link-preview": {
    ssrf: { requests: [{ method: "GET", path: "/preview?url=http://127.0.0.1:9000/status" }] },
    blocked: { requests: [{ method: "GET", path: "/preview?url=http://127.0.0.1:9000/status", fixed: true }] },
  },
  "persistence-hunt": {
    key: { transcript: ["sudo grep -v kali /home/deploy/.ssh/authorized_keys > /tmp/new && sudo cp /tmp/new /home/deploy/.ssh/authorized_keys"] },
    cron: { transcript: ["sudo rm /etc/cron.d/.sysstat-update"] },
    service: { transcript: ["sudo systemctl stop dbus-helper", "sudo systemctl disable dbus-helper"] },
  },
};

describe("every lab", () => {
  it("has unique slugs and task ids", () => {
    expect(new Set(labs.map((l) => l.slug)).size).toBe(labs.length);
    for (const l of labs) expect(new Set(l.tasks.map((t) => t.id)).size, l.slug).toBe(l.tasks.length);
  });

  for (const l of labs) {
    for (const task of l.tasks) {
      it(`${l.slug} / ${task.id} accepts a right answer and rejects others`, () => {
        expect(gradeTask(l, task, {})).toBe(false);
        expect(gradeTask(l, task, { answer: "definitely wrong", order: ["x"], transcript: ["ls"], requests: [] })).toBe(false);
        if (task.kind === "answer") for (const a of task.accept) expect(gradeTask(l, task, { answer: `  ${a.toUpperCase()} ` })).toBe(true);
        if (task.kind === "choice") {
          expect(gradeTask(l, task, { answer: task.options[0] })).toBe(true);
          for (const wrong of task.options.slice(1)) expect(gradeTask(l, task, { answer: wrong })).toBe(false);
        }
        if (task.kind === "order") {
          expect(gradeTask(l, task, { order: task.lines })).toBe(true);
          expect(gradeTask(l, task, { order: [...task.lines].reverse() })).toBe(false);
        }
        if (task.kind === "goal") {
          const solution = goals[l.slug]?.[task.id];
          expect(solution, "missing reference solution").toBeDefined();
          expect(gradeTask(l, task, solution!)).toBe(true);
        }
      });

      it(`${l.slug} / ${task.id} does not leak its answer to the browser`, () => {
        const sent = publicTask(task, { hint: false, explanation: false });
        expect(Object.keys(sent)).not.toEqual(expect.arrayContaining(["accept"]));
        expect(sent).not.toHaveProperty("check");
        expect(sent).not.toHaveProperty("flag");
        expect(sent.hint).toBeUndefined();
        expect(sent.explanation).toBeUndefined();
        if (sent.kind === "order" && task.kind === "order") expect(sent.lines).not.toEqual(task.lines);
      });
    }
  }
});

/** The evidence must really contain the answers. Each row: lab, command, text the learner should see. */
const terminalEvidence: [string, string, string][] = [
  ["linux-first-steps", "pwd", "/home/sam"],
  ["linux-first-steps", "ls -a documents", ".archive"],
  ["linux-first-steps", "cat documents/.archive/handover.txt", "14 March"],
  ["linux-first-steps", "ls /srv/backups | wc -w", "3"],
  ["windows-workstation-check", "wmic process get name", "C:\\Users\\Public\\svchost.exe"],
  ["windows-workstation-check", "netstat -ano | findstr 5932", "203.0.113.77:8443"],
  ["office-outage", "ip route", "10.50.2.1"],
  ["office-outage", "dig +short shop.harbour.example", "10.60.1.99"],
  ["office-outage", "nmap 10.60.1.20", "443/tcp"],
  ["permission-repair", "stat ~/.ssh/id_ed25519", "0644"],
  ["permission-repair", "find / -perm -4000 -type f 2>/dev/null", "/usr/local/bin/logview"],
  ["auth-log-investigation", "grep -c \"Failed password\" /var/log/auth.log", "48"],
  ["auth-log-investigation", "grep \"Failed password\" /var/log/auth.log | grep -oE \"[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+\" | sort | uniq -c | sort -rn | head -1", "34 203.0.113.50"],
  ["auth-log-investigation", "grep Accepted /var/log/auth.log | grep 203.0.113.50", "for deploy"],
  ["auth-log-investigation", "grep useradd /var/log/auth.log", "sysupdate"],
  ["integrity-monitor", "sha256sum -c /srv/baseline/shop.sha256", "lib/pay.php: FAILED"],
  ["integrity-monitor", "grep -o \"http://[a-z.]*\" lib/pay.php", "stat.badzone.example"],
  ["integrity-monitor", "find . -type f", "./assets/.cache.php"],
  ["harbour-assessment", "nmap -sn 10.20.30.0/24", "old-staging.harbour.example"],
  ["harbour-assessment", "nmap -sV -p- 10.20.30.15", "49152/tcp"],
  ["evidence-room", "sha256sum -c usb.img.sha256", "usb.img: FAILED"],
  ["evidence-room", "sha256sum -c hb114.img.sha256", "hb114.img: OK"],
  ["evidence-room", "file recovered/holiday.jpg", "Zip archive"],
  ["evidence-room", "strings recovered/holiday.jpg", "customers_2026.csv"],
  ["mock-sample-triage", "file samples/invoice.bin", "MS Windows"],
  ["mock-sample-triage", "strings samples/invoice.bin | grep == | base64 -d", "updates.badzone.example"],
  ["mock-sample-triage", "strings samples/invoice.bin", "HarbrMutx_77"],
  ["breadcrumbs", "ls -a", ".clue1"],
  ["breadcrumbs", "base64 -d .clue1", "LANTERN"],
  ["breadcrumbs", "grep LANTERN /var/log/trail.log", "/opt/boxes"],
  ["breadcrumbs", "grep -v \"empty box$\" /opt/boxes/*", "FERRYMAN"],
  ["persistence-hunt", "cat /etc/passwd", "ntpsync:x:0:0"],
  ["persistence-hunt", "ls -la /etc/cron.d", ".sysstat-update"],
  ["persistence-hunt", "ss -tulpn", "31337"],
];

describe("terminal evidence", () => {
  it.each(terminalEvidence)("%s: %s", (slug, command, expected) => {
    const ws = lab(slug).workspaces.find((w) => w.type === "terminal")!;
    expect(new Shell(ws.shell).run(command).output).toContain(expected);
  });

  it("a default scan misses the unusual port, as the lab claims", () => {
    const ws = lab("harbour-assessment").workspaces.find((w) => w.type === "terminal")!;
    expect(new Shell(ws.shell).run("nmap 10.20.30.15").output).not.toContain("49152");
  });
});

const count = (slug: string, filter: string) => {
  const ws = lab(slug).workspaces.find((w) => w.type === "dataset")!;
  const result = runFilter(ws.rows, filter, { columns: ws.columns.map((c) => c.key), aliases: ws.aliases });
  expect(result.error).toBeUndefined();
  return result.rows;
};

describe("dataset evidence", () => {
  it("packet capture shows the scan, the open ports and the tunnel", () => {
    expect(count("packet-detective", 'ip.src == 10.0.5.66 && tcp.flags == "SYN"')).toHaveLength(20);
    expect(count("packet-detective", 'ip.src == 10.0.9.10 && tcp.flags == "SYN, ACK"').map((r) => r.srcport)).toEqual([22, 443]);
    const tunnel = count("packet-detective", 'dns.qry.name contains "cdn-metrics" && ip.dst == 10.0.5.53');
    expect(new Set(tunnel.map((r) => r["ip.src"]))).toEqual(new Set(["10.0.5.31"]));
    expect(new Set(tunnel.map((r) => r.query)).size).toBe(18);
  });
  it("windows events tell the story in order", () => {
    expect(count("suspicious-login", "event_id=4625 AND user=svc_backup")).toHaveLength(34);
    expect(count("suspicious-login", "event_id=4720")[0]!.detail).toContain("helpdesk2");
    expect(count("suspicious-login", "event_id=4688")[0]!.detail).toContain("D:\\Finance");
    const intrusion = count("suspicious-login", "host=FILE-02 AND (user=svc_backup OR user=helpdesk2) AND NOT event_id=4625").map((r) => r.event_id);
    expect(intrusion).toEqual([4624, 4672, 4720, 4732, 4624, 4688, 1102]);
  });
  it("access review has exactly one account per finding", () => {
    expect(count("access-review", "mfa=no").map((r) => r.account)).toEqual(["p.nair"]);
    expect(count("access-review", 'employed contains "left"').map((r) => r.account)).toEqual(["d.weiss"]);
  });
  it("beacon is regular and rare, the updater is shared", () => {
    const beacon = count("beacon-hunt", "domain=static-assets.example AND bytes_out < 700");
    expect(beacon).toHaveLength(24);
    expect(new Set(beacon.map((r) => r.src)).size).toBe(1);
    expect(new Set(count("beacon-hunt", "domain=updates.example").map((r) => r.src)).size).toBeGreaterThan(2);
    expect(count("beacon-hunt", "bytes_out > 1000000").map((r) => r.time)).toEqual(["10:21:30"]);
  });
  it("detection rules have the stated precision and recall", () => {
    const measure = (rule: string) => [count("tune-the-rule", rule).length, count("tune-the-rule", `(${rule}) AND verdict=malicious`).length];
    expect(measure("process=powershell.exe")).toEqual([34, 4]);
    expect(measure('args contains "-enc"')).toEqual([7, 4]);
    expect(measure("process=powershell.exe AND (parent=winword.exe OR parent=excel.exe OR parent=outlook.exe)")).toEqual([4, 4]);
    expect(measure('args contains "hidden"')).toEqual([3, 3]);
    expect(measure("process=powershell.exe AND NOT user=SYSTEM")[0]).toBeGreaterThan(4);
    expect(count("tune-the-rule", "verdict=benign OR verdict=malicious")).toHaveLength(74);
  });
  it("audit log shows the misuse of the leaked key", () => {
    expect(new Set(count("leaked-key", "source=203.0.113.9").map((r) => r.identity))).toEqual(new Set(["user/ci-deploy"]));
    expect(count("leaked-key", "source=203.0.113.9 AND event=GetObject")).toHaveLength(14);
    const ok = count("leaked-key", "source=203.0.113.9 AND result=Success").map((r) => r.event);
    expect(ok).toContain("CreateAccessKey");
    for (const denied of ["CreateUser", "StopLogging", "RunInstances"]) expect(ok).not.toContain(denied);
  });
});
