import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db, schema } from "@/lib/db";
import * as mail from "@/lib/mail";
import { Client, member, PASSWORD } from "./client";

const signedIn = async (c: Client) => (await c.get("/api/profile/export")).status === 200;

describe("registration", () => {
  it("creates a student with an Argon2id hash and no plaintext", async () => {
    const { email, client } = await member();
    const [user] = await db.select().from(schema.user).where(eq(schema.user.email, email));
    const [account] = await db.select().from(schema.account).where(eq(schema.account.userId, user!.id));
    expect(user!.role).toBe("student");
    expect(account!.password).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await signedIn(client)).toBe(true);
  });
  it.each([["short", "Use at least 12"], ["aaaaaaaaaaaaaaaa", "different characters"], ["Password123456!", "common password"]])("rejects the weak password %s", async (password, reason) => {
    const r = await new Client().post("/api/auth/sign-up/email", { name: "Test", email: `weak${Math.random()}@test.example`, password });
    expect(r.status).toBe(400);
    expect(r.json.message).toContain(reason);
  });
  it("rejects a password that contains the name or address", async () => {
    const r = await new Client().post("/api/auth/sign-up/email", { name: "Rosalind", email: "ros@test.example", password: "rosalind-in-paris-52" });
    expect(r.status).toBe(400);
  });
  it.each(["role", "emailVerified", "id", "goalMinutes"])("ignores or refuses a client-supplied %s", async (field) => {
    const email = `mass${field}${Date.now()}@test.example`.toLowerCase();
    await new Client().post("/api/auth/sign-up/email", { name: "Mallory", email, password: PASSWORD, [field]: field === "goalMinutes" ? 999 : field === "emailVerified" ? true : "admin" });
    const [user] = await db.select().from(schema.user).where(eq(schema.user.email, email));
    if (user) {
      expect(user.role).toBe("student");
      expect(user.emailVerified).toBe(false);
      expect(user.id).not.toBe("admin");
      expect(user.goalMinutes).toBe(20);
    }
  });
  it("answers the same for a new and an existing address", async () => {
    const { email } = await member();
    const again = await new Client().post("/api/auth/sign-up/email", { name: "Someone Else", email, password: "another-long-secret-44" });
    const fresh = await new Client().post("/api/auth/sign-up/email", { name: "Someone Else", email: `new${Date.now()}@test.example`, password: "another-long-secret-44" });
    expect(again.status).toBe(fresh.status);
    expect(Object.keys(again.json).sort()).toEqual(Object.keys(fresh.json).sort());
    expect(Object.keys(again.json.user).sort()).toEqual(Object.keys(fresh.json.user).sort());
    // The existing account keeps its password.
    expect((await new Client().post("/api/auth/sign-in/email", { email, password: "another-long-secret-44" })).status).toBe(401);
  });
});

describe("login and logout", () => {
  it("gives the same answer for a wrong password and an unknown address", async () => {
    const { email } = await member();
    const wrong = await new Client().post("/api/auth/sign-in/email", { email, password: "wrong-password-0000" });
    const unknown = await new Client().post("/api/auth/sign-in/email", { email: "nobody@test.example", password: "wrong-password-0000" });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.json).toEqual(unknown.json);
  });
  it("sets a session cookie that scripts and other sites cannot use", async () => {
    const { email } = await member();
    const r = await new Client().post("/api/auth/sign-in/email", { email, password: PASSWORD });
    const cookie = r.headers.getSetCookie().find((c) => c.startsWith("cyberlab.session_token"))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
  });
  it("issues a new session at each login and ends it on the server at logout", async () => {
    const { client, email, id } = await member();
    const stolen = new Client();
    stolen.cookies = new Map(client.cookies);
    const second = new Client();
    await second.post("/api/auth/sign-in/email", { email, password: PASSWORD });
    expect(second.cookies.get("cyberlab.session_token")).not.toBe(client.cookies.get("cyberlab.session_token"));
    await client.post("/api/auth/sign-out");
    expect(await signedIn(stolen)).toBe(false);
    expect(await signedIn(second)).toBe(true);
    expect(await db.select().from(schema.session).where(eq(schema.session.userId, id))).toHaveLength(1);
  });
  it("rejects expired and tampered sessions", async () => {
    const { client, id } = await member();
    const token = client.cookies.get("cyberlab.session_token")!;
    const forged = new Client();
    forged.cookies.set("cyberlab.session_token", `${token.slice(0, -6)}AAAAAA`);
    expect(await signedIn(forged)).toBe(false);
    await db.update(schema.session).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.session.userId, id));
    expect(await signedIn(client)).toBe(false);
  });
  it("limits guesses per account even when the address changes", async () => {
    const { email } = await member();
    const codes: number[] = [];
    for (let i = 0; i < 13; i++) codes.push((await new Client().post("/api/auth/sign-in/email", { email, password: `wrong-password-${i}` })).status);
    expect(codes.slice(0, 8).every((c) => c === 401)).toBe(true);
    expect(codes.at(-1)).toBe(429);
    // The right password is refused too while the limit applies.
    expect((await new Client().post("/api/auth/sign-in/email", { email, password: PASSWORD })).status).toBe(429);
  });
  it("limits attempts per address across accounts", async () => {
    const c = new Client();
    let last = 0;
    for (let i = 0; i < 42; i++) last = (await c.post("/api/auth/sign-in/email", { email: `spray${i}@test.example`, password: "wrong-password-1234" })).status;
    expect(last).toBe(429);
  });
  it("refuses a login sent from another site", async () => {
    const { client } = await member();
    const r = await client.post("/api/auth/sign-out", {}, { origin: "https://evil.example" });
    expect(r.status).toBe(403);
    expect(await signedIn(client)).toBe(true);
  });
});

describe("password changes", () => {
  it("resets through a single-use link and ends old sessions", async () => {
    const { client, email } = await member();
    const sent = vi.spyOn(mail, "sendMail").mockResolvedValue();
    const known = await new Client().post("/api/auth/request-password-reset", { email, redirectTo: "/reset-password" });
    const unknown = await new Client().post("/api/auth/request-password-reset", { email: "nobody@test.example", redirectTo: "/reset-password" });
    expect(known.json).toEqual(unknown.json);
    expect(sent).toHaveBeenCalledTimes(1);
    const token = /reset-password\/([^?\s]+)/.exec(sent.mock.calls[0]![0].text)![1]!;
    sent.mockRestore();
    expect((await new Client().post("/api/auth/reset-password", { token, newPassword: "short" })).status).toBe(400);
    expect((await new Client().post("/api/auth/reset-password", { token, newPassword: "copper-meadow-signal-3" })).status).toBe(200);
    expect((await new Client().post("/api/auth/reset-password", { token, newPassword: "copper-meadow-signal-4" })).status).toBe(400);
    expect(await signedIn(client)).toBe(false);
    expect((await new Client().post("/api/auth/sign-in/email", { email, password: PASSWORD })).status).toBe(401);
    expect((await new Client().post("/api/auth/sign-in/email", { email, password: "copper-meadow-signal-3" })).status).toBe(200);
  });
  it("does not redirect a reset link to another site", async () => {
    const { email } = await member();
    const r = await new Client().post("/api/auth/request-password-reset", { email, redirectTo: "https://evil.example/steal" });
    expect(r.status).toBe(403);
  });
  it("needs the current password to change it", async () => {
    const { client } = await member();
    expect((await client.post("/api/auth/change-password", { currentPassword: "not-the-password-1", newPassword: "copper-meadow-signal-3" })).status).toBe(400);
  });
});

describe("account deletion", () => {
  it("needs the password and removes every personal record", async () => {
    const { client, id } = await member();
    await client.patch("/api/profile", { goalMinutes: 30 });
    await client.post("/api/issues", { location: "/dashboard", message: "Something looks wrong here" });
    await client.post("/api/labs/breadcrumbs", { taskId: "decode", answer: "lantern" });
    expect((await client.post("/api/auth/delete-user", {})).status).toBe(400);
    expect((await client.post("/api/auth/delete-user", { password: "wrong-password-123" })).status).toBe(400);
    expect((await client.post("/api/auth/delete-user", { password: PASSWORD })).status).toBe(200);
    expect(await signedIn(client)).toBe(false);
    for (const t of [schema.labProgress, schema.xpEvent, schema.dailyActivity, schema.session, schema.account]) expect(await db.select().from(t).where(eq(t.userId, id))).toHaveLength(0);
    const reports = await db.select().from(schema.issueReport).where(eq(schema.issueReport.message, "Something looks wrong here"));
    expect(reports.every((r) => r.userId === null)).toBe(true);
  });
  it("disables the library's unvalidated profile endpoints", async () => {
    const { client, id } = await member();
    const r = await client.post("/api/auth/update-user", { name: "<b>x</b>", role: "admin" });
    expect(r.status).toBe(404);
    const [user] = await db.select().from(schema.user).where(eq(schema.user.id, id));
    expect(user!.role).toBe("student");
  });
});
