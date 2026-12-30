import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Role } from "@/lib/auth/permissions";

type Handler = (request: Request, segment: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>>;

const files = import.meta.glob<RouteModule>("../../src/app/api/**/route.ts", { eager: true });
export const routes = Object.entries(files).map(([file, module]) => {
  const pattern = file.replace("../../src/app", "").replace("/route.ts", "");
  const names: string[] = [];
  const regex = new RegExp(`^${pattern.replace(/\[\.\.\.\w+\]/g, ".+").replace(/\[(\w+)\]/g, (_, n: string) => { names.push(n); return "([^/]+)"; })}$`);
  return { pattern, module, regex, names };
});

export const ORIGIN = "http://localhost:3000";
type Options = { origin?: string | null; headers?: Record<string, string>; raw?: BodyInit };

/** Calls the real route handlers with real cookies against the test database. */
export class Client {
  cookies = new Map<string, string>();
  ip = `10.99.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests read many response shapes
  async request(method: keyof RouteModule, path: string, body?: unknown, options: Options = {}): Promise<{ status: number; json: any; headers: Headers; text: string }> {
    const url = new URL(path, ORIGIN);
    const route = routes.find((r) => r.regex.test(url.pathname));
    const handler = route?.module[method];
    if (!route || !handler) return { status: 405, json: null, headers: new Headers(), text: "" };
    const match = route.regex.exec(url.pathname)!;
    const headers = new Headers({ "x-real-ip": this.ip, ...options.headers });
    if (options.origin !== null) headers.set("origin", options.origin ?? ORIGIN);
    if (this.cookies.size) headers.set("cookie", [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    if ((body !== undefined || options.raw !== undefined) && !headers.has("content-type")) headers.set("content-type", "application/json");
    const request = new Request(url, { method, headers, body: options.raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
    const res = await handler(request, { params: Promise.resolve(Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(match[i + 1]!)]))) });
    for (const line of res.headers.getSetCookie()) {
      const [pair = ""] = line.split(";");
      const i = pair.indexOf("=");
      if (/max-age=0/i.test(line)) this.cookies.delete(pair.slice(0, i));
      else this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, headers: res.headers, text };
  }

  get = (path: string, o?: Options) => this.request("GET", path, undefined, o);
  post = (path: string, body: unknown = {}, o?: Options) => this.request("POST", path, body, o);
  put = (path: string, body: unknown = {}, o?: Options) => this.request("PUT", path, body, o);
  patch = (path: string, body: unknown = {}, o?: Options) => this.request("PATCH", path, body, o);
  delete = (path: string, o?: Options) => this.request("DELETE", path, undefined, o);
}

export const PASSWORD = "violet-harbour-lantern-7";
let n = 0;

export async function member(role: Role = "student") {
  const client = new Client();
  const email = `user${++n}.${Date.now()}@test.example`;
  await client.post("/api/auth/sign-up/email", { name: `User ${n}`, email, password: PASSWORD });
  if (role !== "student") await db.update(schema.user).set({ role }).where(eq(schema.user.email, email));
  await client.post("/api/auth/sign-in/email", { email, password: PASSWORD });
  const [user] = await db.select().from(schema.user).where(eq(schema.user.email, email));
  return { client, email, id: user!.id };
}

export async function moduleBySlug(slug: string) {
  const s = schema;
  const [m] = await db.select().from(s.module).where(eq(s.module.slug, slug));
  const lessons = await db.select().from(s.lesson).where(eq(s.lesson.moduleId, m!.id)).orderBy(s.lesson.position);
  const quizzes = await db.select().from(s.quiz).where(eq(s.quiz.moduleId, m!.id));
  return { module: m!, lessons, final: quizzes.find((q) => q.kind === "final")!, checkOf: (lessonId: number) => quizzes.find((q) => q.lessonId === lessonId)! };
}

export async function rightAnswers(quizId: number): Promise<Record<string, string[]>> {
  const rows = await db.select().from(schema.question).where(eq(schema.question.quizId, quizId));
  return Object.fromEntries(rows.map((q) => [q.id, q.correct]));
}

/** Marks a module complete directly, for tests that start further along. */
export async function grantModule(userId: string, slug: string) {
  const { module } = await moduleBySlug(slug);
  await db.insert(schema.moduleCompletion).values({ userId, moduleId: module.id }).onConflictDoNothing();
}
