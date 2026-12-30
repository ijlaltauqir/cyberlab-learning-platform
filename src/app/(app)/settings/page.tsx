import { and, desc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { DeleteAccount, EndSessions, ExportData, PasswordForm, ProfileForm } from "@/components/auth/settings";
import { dateTime, PageHead } from "@/components/ui";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Settings" };

function Section({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="grid gap-x-12 gap-y-5 border-t border-line py-8 lg:grid-cols-[17rem_minmax(0,1fr)]"><div><h2 id={id} className="text-lg">{title}</h2><p className="mt-1 text-[0.95rem] text-muted">{text}</p></div><div>{children}</div></section>;
}

/** A short device name from the browser's user agent. */
function device(agent: string | null) {
  const a = agent ?? "";
  const browser = /Edg\//.test(a) ? "Edge" : /Firefox\//.test(a) ? "Firefox" : /Chrome\//.test(a) ? "Chrome" : /Safari\//.test(a) ? "Safari" : "Unknown browser";
  const os = /Android/.test(a) ? "Android" : /iPhone|iPad/.test(a) ? "iOS" : /Windows/.test(a) ? "Windows" : /Mac OS/.test(a) ? "macOS" : /Linux/.test(a) ? "Linux" : "unknown system";
  return `${browser} on ${os}`;
}

export default async function Settings() {
  const user = await requireUser();
  const current = await auth().api.getSession({ headers: await headers() });
  const sessions = await db.select({ id: schema.session.id, agent: schema.session.userAgent, ip: schema.session.ipAddress, at: schema.session.updatedAt }).from(schema.session).where(and(eq(schema.session.userId, user.id), gt(schema.session.expiresAt, new Date()))).orderBy(desc(schema.session.updatedAt)).limit(20);
  return (
    <>
      <PageHead title="Settings">{user.email}</PageHead>
      <Section id="s-profile" title="Profile and goal" text="Your name and how long you want to study each day."><ProfileForm name={user.name} goalMinutes={user.goalMinutes} /></Section>
      <Section id="s-password" title="Password" text="Changing it signs you out everywhere else."><PasswordForm /></Section>
      <Section id="s-sessions" title="Signed-in devices" text="Sessions end after 7 days without use.">
        <ul className="mb-4">{sessions.map((x) => <li key={x.id} className="border-b border-line py-2.5">{device(x.agent)}{x.id === current?.session.id ? <span className="ml-2 text-accent">This device</span> : null}<p className="text-sm text-muted">{x.ip ? `${x.ip}, ` : ""}last active {dateTime(x.at)}</p></li>)}</ul>
        <EndSessions others={sessions.length - 1} />
      </Section>
      <Section id="s-data" title="Your data" text="Everything stored about you, as one JSON file."><ExportData /></Section>
      <Section id="s-delete" title="Delete account" text="Removes your account and learning history."><DeleteAccount /></Section>
    </>
  );
}
