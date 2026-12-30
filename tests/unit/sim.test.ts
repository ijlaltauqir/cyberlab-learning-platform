import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { compileFilter, runFilter } from "@/lib/sim/filter";
import { gradeTask, normalize } from "@/lib/sim/grade";
import { globMatch, Pattern, PatternError } from "@/lib/sim/regex";
import { sha256 } from "@/lib/sim/sha256";
import { LIMITS, Shell, type ShellConfig } from "@/lib/sim/shell";
import { evaluateWhere, replay, send, wouldExecute } from "@/lib/sim/web";
import { labs } from "@content/labs";

const config: ShellConfig = {
  user: "sam", host: "box", groups: ["staff"],
  fs: {
    "/home/sam/a.txt": "one\ntwo\nthree\n", "/home/sam/my file.txt": "spaced\n", "/home/sam/dir/b.log": "x=1\ny=2\n",
    "/etc/shadow": { content: "root:hash\n", mode: 0o640 }, "/root/secret.txt": "top\n", "/root": { dir: true, mode: 0o700 },
  },
};
const run = (...lines: string[]) => {
  const shell = new Shell(config);
  let output = "";
  for (const l of lines) output = shell.run(l).output;
  return output;
};

describe("shell isolation", () => {
  it.each(["bash", "sh -c id", "python3 -c 'print(1)'", "node -e 1", "curl http://example.com", "wget x", "nc -l 1", "eval ls", "exec ls", "ssh root@localhost", "env", "printenv", "./a.txt"])("has no command for: %s", (cmd) => {
    expect(run(cmd)).toContain("command not found");
  });
  it.each(["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"])("does not resolve %s through the prototype chain", (cmd) => {
    expect(run(cmd)).toContain("command not found");
    expect(run(`help ${cmd}`)).toContain("no help topics");
  });
  it("does not expose the server's environment, files or processes", () => {
    process.env.CANARY_SECRET = "canary-value";
    expect(run("echo $CANARY_SECRET $DATABASE_URL ${BETTER_AUTH_SECRET} $constructor $__proto__").trim()).toBe("");
    expect(run("cat /etc/hostname")).toContain("No such file");
    expect(run("cat ../../../../../../proc/self/environ")).toContain("No such file");
    expect(run("ps aux")).toBe("USER       PID %CPU %MEM COMMAND");
  });
  it("treats command substitution as text", () => {
    expect(run("echo $(whoami)")).toContain("$(whoami)");
    expect(run("echo `id`")).toContain("`id`");
  });
  it("handles files named like prototype members", () => {
    expect(run("mkdir __proto__", "touch __proto__/constructor", "ls __proto__")).toBe("constructor");
    expect(({} as Record<string, unknown>).constructor).toBe(Object);
  });
  it("answers only for hosts in the lab", () => {
    expect(run("nmap 8.8.8.8")).toContain("outside this lab");
    expect(run("ping example.com")).toContain("not known");
  });
});

describe("shell limits", () => {
  it("cuts long lines, long output and huge files", () => {
    expect(run(`echo ${"a".repeat(5000)}`).length).toBeLessThanOrEqual(LIMITS.line);
    const grow = ["echo aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa > f", ...Array.from({ length: 30 }, () => "cat f f > g && mv g f")];
    expect(run(...grow, "wc -c f").split(" ")[0]!.length).toBeLessThanOrEqual(5);
    expect(run(...grow, "cat f f f f f f f f").length).toBeLessThanOrEqual(LIMITS.output + 30);
  });
  it("limits the number of files", () => {
    const shell = new Shell(config);
    let last = "";
    for (let i = 0; i < 700; i++) last = shell.run(`touch f${i}`).output;
    expect(last).toContain("No space left");
  });
  it("refuses transcripts that are too long", () => {
    const lab = labs.find((l) => l.slug === "linux-first-steps")!;
    const task = lab.tasks.find((t) => t.id === "folder")!;
    expect(gradeTask(lab, task, { transcript: ["mkdir inbox", ...Array(LIMITS.transcript).fill("ls")] })).toBe(false);
  });
});

describe("shell behaviour", () => {
  it("supports pipes, redirects, quotes, chaining and globs", () => {
    expect(run("cat a.txt | grep t | wc -l")).toBe("2");
    expect(run("cat 'my file.txt'")).toBe("spaced");
    expect(run('echo "$USER in $HOME"')).toBe("sam in /home/sam");
    expect(run("echo hi > n.txt", "echo again >> n.txt", "cat n.txt")).toBe("hi\nagain");
    expect(run("ls nope && echo yes")).not.toContain("yes");
    expect(run("ls nope 2>/dev/null || echo no")).toBe("no");
    expect(run("cat dir/*.log | cut -d = -f 2 | sort -rn")).toBe("2\n1");
    expect(run("awk '{print $1}' a.txt | tail -1")).toBe("three");
    expect(run("cat 'unclosed")).toContain("unexpected EOF");
  });
  it("enforces permissions", () => {
    expect(run("cat /etc/shadow")).toContain("Permission denied");
    expect(run("cat /root/secret.txt")).toContain("Permission denied");
    expect(run("cd /root")).toContain("Permission denied");
    expect(run("sudo cat /etc/shadow")).toContain("not in the sudoers file");
    expect(run("rm /etc/shadow")).toContain("Permission denied");
    expect(run("chmod 777 /etc/shadow")).toContain("not permitted");
  });
  it("applies symbolic and octal modes", () => {
    expect(run("chmod u+x,go-r a.txt", "ls -l a.txt")).toMatch(/^-rwx------/);
    expect(run("chmod 4755 a.txt", "ls -l a.txt")).toMatch(/^-rwsr-xr-x/);
    expect(run("chmod banana a.txt")).toContain("invalid mode");
  });
  it("is deterministic", () => {
    const lines = ["mkdir x", "echo 1 > x/y", "ls -laR", "sha256sum x/y"];
    expect(run(...lines)).toBe(run(...lines));
  });
});

describe("linear-time regex", () => {
  it("matches like the standard engine on ordinary patterns", () => {
    const samples = ["Failed password for root from 10.0.0.1", "abc123", "", "aaa", "foo-bar_baz", "2026-03-03 02:11", "x[1]"];
    const patterns = ["Failed", "^a+$", "[0-9]{1,3}(\\.[0-9]{1,3}){3}", "foo|bar", "\\w+_\\w+", "^$", "[^a-z]", "a{2,}", "(ab)?c", "\\d\\d:\\d\\d$", "x\\[1\\]", "[[:digit:]]+"];
    for (const p of patterns) for (const s of samples) expect(new Pattern(p).test(s), `${p} on ${s}`).toBe(new RegExp(p.replace("[[:digit:]]", "[0-9]")).test(s));
  });
  it("finds all matches", () => {
    expect(new Pattern("[0-9]+").findAll("a1b22c333")).toEqual(["1", "22", "333"]);
    expect(new Pattern("http", { ignoreCase: true }).findAll("HTTP http")).toHaveLength(2);
  });
  it("does not blow up on patterns that hang a backtracking engine", () => {
    const start = performance.now();
    for (const p of ["(a+)+$", "(a|a)*b", "(.*)*x", "([a-z]+)*[0-9]"]) new Pattern(p).test(`${"a".repeat(400)}!`);
    expect(performance.now() - start).toBeLessThan(1500);
  });
  it("rejects broken and oversized patterns", () => {
    for (const p of ["(", "[a", "*a", "a\\", ")", `${"(".repeat(80)}`, "((a{999}){999}){999}"]) expect(() => new Pattern(p), p).toThrow(PatternError);
  });
  it("matches globs", () => {
    expect(globMatch("*.php", "index.php")).toBe(true);
    expect(globMatch("a?c*", "abcdef")).toBe(true);
    expect(globMatch("*.php", "index.phps")).toBe(false);
    expect(globMatch(`${"*a".repeat(20)}b`, "a".repeat(300))).toBe(false);
  });
});

it("sha256 agrees with Node's implementation", () => {
  for (const s of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "é漢字\u0000", "x".repeat(5000)]) {
    expect(sha256(s)).toBe(createHash("sha256").update(s).digest("hex"));
  }
});

describe("evidence filter", () => {
  const schema = { columns: ["user", "id", "protocol"], aliases: { who: ["user"] } };
  const rows = [{ user: "amira", id: 4625, protocol: "DNS" }, { user: "svc_backup", id: 4624, protocol: "TCP" }];
  const ids = (q: string) => runFilter(rows, q, schema).rows.map((r) => r.id);
  it("supports comparison, wildcards, logic and grouping", () => {
    expect(ids("user=svc_*")).toEqual([4624]);
    expect(ids("id>4624")).toEqual([4625]);
    expect(ids("dns")).toEqual([4625]);
    expect(ids("NOT user=amira")).toEqual([4624]);
    expect(ids("who:amira")).toEqual([4625]);
    expect(ids("(user=amira OR user=svc_backup) AND id=4624")).toEqual([4624]);
    expect(ids("user=amira id=4625")).toEqual([4625]);
    expect(ids("")).toHaveLength(2);
  });
  it("explains mistakes instead of failing", () => {
    expect(runFilter(rows, "nope=1", schema).error).toContain('Unknown field "nope"');
    expect(runFilter(rows, "(user=amira", schema).error).toContain("closing )");
    expect(runFilter(rows, "user=", schema).error).toContain("needs a value");
    expect(runFilter(rows, "__proto__=1", schema).error).toContain("Unknown field");
    expect(() => compileFilter("!".repeat(200) + "a", schema)).toThrow("nested");
  });
});

describe("simulated web apps", () => {
  const user = { id: 1, email: "a@b.example", password_hash: "h", role: "admin" };
  it("evaluates SQL conditions like a database would", () => {
    expect(evaluateWhere("email = 'a@b.example' AND password_hash = 'x'", user)).toBe(false);
    expect(evaluateWhere("email = '' OR 1=1 --' AND password_hash = 'x'", user)).toBe(true);
    expect(evaluateWhere("email = 'O''Brien'", { ...user, email: "O'Brien" })).toBe(true);
    expect(() => evaluateWhere("email = '", user)).toThrow("unterminated");
    expect(() => evaluateWhere(`${"(".repeat(200)}1=1`, user)).toThrow("too deep");
  });
  it("accepts an honest login without raising the injection flag", () => {
    const res = send("login", { method: "POST", path: "/login", body: "email=amira@papertrail.example&password=harbour-lamp-42" }, []);
    expect(res.status).toBe(200);
    expect(res.flags).toEqual([]);
  });
  it("fixed versions never raise the vulnerability flags", () => {
    expect(replay("invoices", [{ method: "GET", path: "/api/invoices/1043", fixed: true }]).has("idor")).toBe(false);
    expect(replay("login", [{ method: "POST", path: "/login", body: "email=' OR 1=1 -- &password=", fixed: true }]).has("sqli")).toBe(false);
    const post = { method: "POST" as const, path: "/comments", body: "text=<script>1</script>" };
    expect(replay("comments", [post, { method: "GET", path: "/comments", fixed: true }]).has("xss")).toBe(false);
    expect(replay("preview", [{ method: "GET", path: "/preview?url=http://127.0.0.1:9000/status", fixed: true }]).has("ssrf")).toBe(false);
  });
  it("recognises executable markup", () => {
    expect(wouldExecute("<b onmouseover=x>")).toBe(true);
    expect(wouldExecute("<a href='javascript:1'>")).toBe(true);
    expect(wouldExecute("I like onions = yes, 1 < 2")).toBe(false);
  });
});

it("normalises answers without making different answers equal", () => {
  expect(normalize('  "Svc_Backup". ')).toBe("svc_backup");
  expect(normalize("10.0.5.6")).not.toBe(normalize("10.0.5.66"));
});
