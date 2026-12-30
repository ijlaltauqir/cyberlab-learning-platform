import { sha256 } from "./sha256";

export type WebRequest = { method: "GET" | "POST"; path: string; body?: string; fixed?: boolean };
export type WebResponse = { status: number; body: string; trace: string[]; flags: string[] };
export type Scenario = "invoices" | "login" | "comments" | "preview";

/**
 * Toy web applications as pure functions. Each has a vulnerable and a fixed version so learners can
 * compare them. Nothing here reaches a network, a database or the page: responses are shown as text.
 */
type App = (req: WebRequest, history: WebRequest[]) => WebResponse;

const json = (status: number, data: unknown, trace: string[], flags: string[] = []): WebResponse => ({
  status, body: JSON.stringify(data, null, 2), trace, flags,
});

const INVOICES = [
  { id: 1041, ownerId: 14, customer: "Amira Haddad", total: "120.00", note: "Annual hosting" },
  { id: 1042, ownerId: 14, customer: "Amira Haddad", total: "45.50", note: "Domain renewal" },
  { id: 1043, ownerId: 22, customer: "Northlight Clinic", total: "8640.00", note: "Backup contract, reference NL-7731" },
  { id: 1044, ownerId: 31, customer: "Harbour Books", total: "310.25", note: "Support hours" },
];

const invoices: App = ({ method, path, fixed }) => {
  const url = path.split("?")[0]!;
  if (method !== "GET") return json(405, { error: "Method not allowed" }, []);
  if (url === "/api/me") return json(200, { id: 14, name: "Amira Haddad" }, ["session cookie maps to user 14"]);
  if (url === "/api/invoices") {
    return json(200, INVOICES.filter((i) => i.ownerId === 14).map(({ id, total }) => ({ id, total })), ["SELECT id, total FROM invoices WHERE owner_id = 14"]);
  }
  const id = Number(/^\/api\/invoices\/(\d{1,9})$/.exec(url)?.[1]);
  if (!id) return json(404, { error: "Not found" }, []);
  const found = INVOICES.find((i) => i.id === id && (!fixed || i.ownerId === 14));
  const trace = [fixed ? `SELECT * FROM invoices WHERE id = ${id} AND owner_id = 14` : `SELECT * FROM invoices WHERE id = ${id}`];
  if (!found) return json(404, { error: "Not found" }, trace, fixed && INVOICES.some((i) => i.id === id && i.ownerId !== 14) ? ["idor-blocked"] : []);
  return json(200, found, trace, found.ownerId === 14 ? [] : ["idor"]);
};

type SqlUser = { id: number; email: string; password_hash: string; role: string };
const USERS: SqlUser[] = [
  { id: 1, email: "admin@papertrail.example", password_hash: sha256("not-guessable-9f27"), role: "admin" },
  { id: 2, email: "amira@papertrail.example", password_hash: sha256("harbour-lamp-42"), role: "member" },
];

/** Evaluates the WHERE clause of one fixed query shape, enough to show how quotes change its meaning. */
export function evaluateWhere(sql: string, user: SqlUser): boolean {
  const tokens: string[] = [];
  for (let i = 0; i < sql.length; ) {
    const ch = sql[i]!;
    if (/\s/.test(ch)) i++;
    else if (sql.startsWith("--", i)) break;
    else if (ch === "'") {
      let text = "";
      i++;
      for (;;) {
        if (i >= sql.length) throw new Error("unterminated quoted string");
        if (sql[i] === "'" && sql[i + 1] === "'") {
          text += "'";
          i += 2;
        } else if (sql[i] === "'") break;
        else text += sql[i++];
      }
      i++;
      tokens.push(`'${text}`);
    } else if ("()=;".includes(ch)) {
      tokens.push(ch);
      i++;
    } else {
      const m = /^[A-Za-z0-9_@.]+/.exec(sql.slice(i));
      if (!m) throw new Error(`syntax error at or near "${ch}"`);
      tokens.push(m[0]);
      i += m[0].length;
    }
  }
  let p = 0;
  let depth = 0;
  const kw = (w: string) => tokens[p]?.toUpperCase() === w;
  const value = (): string => {
    const t = tokens[p++];
    if (t === undefined) throw new Error("syntax error at end of input");
    if (t.startsWith("'")) return t.slice(1);
    if (/^\d+$/.test(t)) return t;
    if (Object.hasOwn(user, t)) return String(user[t as keyof SqlUser]);
    throw new Error(`syntax error at or near "${t}"`);
  };
  const term = (): boolean => {
    if (++depth > 40) throw new Error("expression is too deep");
    if (kw("NOT")) {
      p++;
      return !term();
    }
    if (tokens[p] === "(") {
      p++;
      const v = or();
      if (tokens[p++] !== ")") throw new Error('syntax error: missing ")"');
      return v;
    }
    if (kw("TRUE") || kw("FALSE")) return tokens[p++]!.toUpperCase() === "TRUE";
    const left = value();
    if (tokens[p++] !== "=") throw new Error("syntax error: expected a comparison");
    return left === value();
  };
  const and = (): boolean => {
    let v = term();
    while (kw("AND")) {
      p++;
      const right = term();
      v = v && right;
    }
    return v;
  };
  const or = (): boolean => {
    let v = and();
    while (kw("OR")) {
      p++;
      const right = and();
      v = v || right;
    }
    return v;
  };
  const result = or();
  if (p < tokens.length && tokens[p] !== ";") throw new Error(`syntax error at or near "${tokens[p]}"`);
  return result;
}

const form = (body = "") => Object.fromEntries(new URLSearchParams(body.slice(0, 600)));

const login: App = ({ method, path, body, fixed }) => {
  if (path !== "/login" || method !== "POST") return json(404, { error: "Not found. Try POST /login" }, []);
  const { email = "", password = "" } = form(body);
  const hash = sha256(password);
  const shortHash = `${hash.slice(0, 12)}...`;
  if (fixed) {
    const user = USERS.find((u) => u.email === email && u.password_hash === hash);
    const trace = ["SELECT id, email, role FROM users WHERE email = $1 AND password_hash = $2", `$1 = ${JSON.stringify(email)}   $2 = ${JSON.stringify(shortHash)}`];
    return user ? json(200, { signedInAs: user.email, role: user.role }, trace) : json(401, { error: "Wrong email or password" }, trace, email.includes("'") ? ["sqli-blocked"] : []);
  }
  const where = `email = '${email}' AND password_hash = '${hash}'`;
  const trace = [`SELECT id, email, role FROM users WHERE ${where.replace(hash, shortHash)}`];
  try {
    const user = USERS.find((u) => evaluateWhere(where, u));
    if (!user) return json(401, { error: "Wrong email or password" }, trace);
    const honest = user.email === email && user.password_hash === hash;
    return json(200, { signedInAs: user.email, role: user.role }, trace, honest ? [] : ["sqli"]);
  } catch (error) {
    return json(500, { error: `Database error: ${error instanceof Error ? error.message : "syntax error"}` }, trace, ["sql-error"]);
  }
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Would a browser treat any part of this markup as code? A teaching check, not a sanitizer. */
export function wouldExecute(html: string): boolean {
  return /<script[\s>/]/i.test(html) || /<[a-z][^>]{0,300}[\s/"']on[a-z]{3,20}\s{0,5}=/i.test(html) || /<[a-z][^>]{0,300}(href|src)\s{0,5}=\s{0,5}["']?\s{0,5}javascript:/i.test(html);
}

const comments: App = ({ method, path, body, fixed }, history) => {
  if (path !== "/comments") return json(404, { error: "Not found. Try GET /comments" }, []);
  if (method === "POST") {
    const { text = "" } = form(body);
    return text ? { status: 303, body: "Saved. Request GET /comments to see the page.", trace: [`INSERT INTO comments (text) VALUES ($1)   $1 = ${JSON.stringify(text.slice(0, 200))}`], flags: [] } : json(400, { error: "text is required" }, []);
  }
  const stored = ["Great write-up, thank you.", ...history.filter((r) => r.method === "POST" && r.path === "/comments").map((r) => form(r.body).text ?? "").filter(Boolean)].slice(-6);
  const html = `<ul class="comments">\n${stored.map((t) => `  <li>${fixed ? escapeHtml(t) : t}</li>`).join("\n")}\n</ul>`;
  const runs = wouldExecute(html);
  const attempted = stored.some(wouldExecute);
  return {
    status: 200, body: html,
    trace: [fixed ? "Template: <li>{{ text }}</li>   (HTML-escaped)" : "Template: <li>{{{ text }}}</li>   (inserted raw)", runs ? "Browser: this page would run code supplied by a visitor" : "Browser: every comment is shown as plain text"],
    flags: runs ? ["xss"] : attempted ? ["xss-blocked"] : [],
  };
};

const INTERNAL: Record<string, string> = {
  "http://news.example/story": "<title>Harbour festival opens on Friday</title>",
  "http://127.0.0.1:9000/status": '{"service":"billing-admin","auth":"none","build":"4.2.1"}',
  "http://169.254.169.254/latest/meta-data/": "iam/\ninstance-id\nhostname",
  "http://169.254.169.254/latest/meta-data/iam/": "role-name: preview-worker",
};

const preview: App = ({ method, path, fixed }) => {
  const [route, query = ""] = path.split("?", 2);
  if (method !== "GET" || route !== "/preview") return json(404, { error: "Not found. Try GET /preview?url=http://news.example/story" }, []);
  const url = new URLSearchParams(query).get("url") ?? "";
  const internal = /^http:\/\/(127\.|169\.254\.|localhost)/.test(url);
  if (fixed && !url.startsWith("http://news.example/")) {
    return json(400, { error: "That address is not on the preview allowlist" }, [`blocked before any request was made: ${url.slice(0, 120)}`], internal ? ["ssrf-blocked"] : []);
  }
  const hit = Object.hasOwn(INTERNAL, url) ? INTERNAL[url]! : undefined;
  const trace = [`server fetches ${url.slice(0, 120) || "(nothing)"} from inside its own network`];
  return hit === undefined ? json(502, { error: "Could not fetch that address" }, trace) : { status: 200, body: hit, trace, flags: internal ? ["ssrf"] : [] };
};

const APPS: Record<Scenario, App> = { invoices, login, comments, preview };

export function send(scenario: Scenario, request: WebRequest, history: WebRequest[]): WebResponse {
  return APPS[scenario](request, history);
}

/** Replays a request history and returns every flag it triggered. */
export function replay(scenario: Scenario, requests: WebRequest[]): Set<string> {
  const flags = new Set<string>();
  requests.forEach((r, i) => send(scenario, r, requests.slice(0, i)).flags.forEach((f) => flags.add(f)));
  return flags;
}
