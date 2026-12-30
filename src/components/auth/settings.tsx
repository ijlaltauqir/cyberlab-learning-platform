"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, authApi, messageOf } from "@/lib/client-api";
import { Button, Field, Notice } from "@/components/ui";

function useAction() {
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: string | null }>({ busy: false, error: null, done: null });
  const run = async (work: () => Promise<string | null>) => {
    setState({ busy: true, error: null, done: null });
    try {
      setState({ busy: false, error: null, done: await work() });
    } catch (e) {
      setState({ busy: false, error: messageOf(e), done: null });
    }
  };
  return { ...state, run };
}

const Status = ({ error, done }: { error: string | null; done: string | null }) => (error ? <Notice tone="bad">{error}</Notice> : done ? <Notice tone="good">{done}</Notice> : null);
const data = (e: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;

export function ProfileForm({ name, goalMinutes }: { name: string; goalMinutes: number }) {
  const router = useRouter();
  const a = useAction();
  return (
    <form className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); const v = data(e); a.run(async () => { await api("/profile", { method: "PATCH", body: { name: v.name, goalMinutes: Number(v.goal) } }); router.refresh(); return "Changes saved."; }); }}>
      <Field id="name" label="Name" hint="Appears on your certificates."><input id="name" name="name" className="field" defaultValue={name} minLength={2} maxLength={60} required autoComplete="name" /></Field>
      <Field id="goal" label="Daily goal in minutes" hint="Between 5 and 240."><input id="goal" name="goal" type="number" className="field" defaultValue={goalMinutes} min={5} max={240} required /></Field>
      <Status {...a} />
      <Button type="submit" look="primary" disabled={a.busy}>Save changes</Button>
    </form>
  );
}

export function PasswordForm() {
  const a = useAction();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); const v = data(e); a.run(async () => { await authApi("/change-password", { currentPassword: v.current, newPassword: v.next, revokeOtherSessions: true }); form.current?.reset(); return "Password changed. Other devices were signed out."; }); }}>
      <Field id="current" label="Current password"><input id="current" name="current" type="password" className="field" required autoComplete="current-password" /></Field>
      <Field id="next" label="New password" hint="At least 12 characters."><input id="next" name="next" type="password" className="field" required minLength={12} maxLength={128} autoComplete="new-password" /></Field>
      <Status {...a} />
      <Button type="submit" look="primary" disabled={a.busy}>Change password</Button>
    </form>
  );
}

export function EndSessions({ others }: { others: number }) {
  const router = useRouter();
  const a = useAction();
  return (
    <div className="space-y-3">
      <Button disabled={a.busy || others === 0} onClick={() => a.run(async () => { await authApi("/revoke-other-sessions"); router.refresh(); return "All other devices were signed out."; })}>Sign out all other devices</Button>
      <Status {...a} />
    </div>
  );
}

export function ExportData() {
  const a = useAction();
  return (
    <div className="space-y-3">
      <Button disabled={a.busy} onClick={() => a.run(async () => {
        const json = await api<unknown>("/profile/export");
        const url = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: "application/json" }));
        const link = Object.assign(document.createElement("a"), { href: url, download: "cyberlab-data.json" });
        link.click();
        URL.revokeObjectURL(url);
        return "Your data was downloaded.";
      })}>Download my data</Button>
      <Status {...a} />
    </div>
  );
}

export function DeleteAccount({ children }: { children?: ReactNode }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const a = useAction();
  return (
    <>
      <Button look="danger" onClick={() => dialog.current?.showModal()}>Delete account</Button>
      <dialog ref={dialog} aria-labelledby="delete-title" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-panel border border-edge bg-panel p-6 text-ink">
        <h2 id="delete-title" className="text-xl">Delete your account?</h2>
        <p className="mt-2 text-soft">Your profile, progress, certificates and bookmarks will be removed. This cannot be undone.</p>
        {children}
        <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); const v = data(e); a.run(async () => { await authApi("/delete-user", { password: v.confirm }); router.replace("/login?from=deleted"); router.refresh(); return null; }); }}>
          <Field id="confirm" label="Enter your password to confirm"><input id="confirm" name="confirm" type="password" className="field" required autoComplete="current-password" /></Field>
          <Status {...a} />
          <div className="flex gap-2"><Button type="submit" look="danger" disabled={a.busy}>Delete account</Button><Button look="quiet" onClick={() => dialog.current?.close()}>Keep my account</Button></div>
        </form>
      </dialog>
    </>
  );
}
