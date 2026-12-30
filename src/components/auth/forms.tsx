"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authApi, messageOf } from "@/lib/client-api";
import { Button, Field, Notice } from "@/components/ui";

const link = "text-signal-text underline underline-offset-4";
const values = (e: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;

function useSubmit(run: (v: Record<string, string>) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = values(e);
    setBusy(true);
    setError(null);
    try {
      await run(v);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return { busy, error, onSubmit };
}

export function LoginForm({ notice }: { notice: string | null }) {
  const router = useRouter();
  const { busy, error, onSubmit } = useSubmit(async (v) => {
    await authApi("/sign-in/email", { email: v.email, password: v.password });
    router.replace("/dashboard");
    router.refresh();
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      <h1 className="text-3xl">Sign in</h1>
      {notice ? <Notice>{notice}</Notice> : null}
      <Field id="email" label="Email address"><input id="email" name="email" type="email" className="field" autoComplete="email" required /></Field>
      <Field id="password" label="Password"><input id="password" name="password" type="password" className="field" autoComplete="current-password" required /></Field>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <Button type="submit" look="primary" className="w-full" disabled={busy}>{busy ? "Signing in" : "Sign in"}</Button>
      <p className="flex flex-wrap justify-between gap-2 text-[0.95rem] text-muted"><Link className={link} href="/forgot-password">Forgot your password?</Link><Link className={link} href="/register">Create an account</Link></p>
    </form>
  );
}

export function RegisterForm({ mailEnabled }: { mailEnabled: boolean }) {
  const router = useRouter();
  const { busy, error, onSubmit } = useSubmit(async (v) => {
    await authApi("/sign-up/email", { name: v.name, email: v.email, password: v.password });
    if (mailEnabled) return router.replace("/login?from=verify");
    // The server answers the same for new and existing addresses. A sign-in settles which one it was.
    try {
      await authApi("/sign-in/email", { email: v.email, password: v.password });
      router.replace("/dashboard");
      router.refresh();
    } catch {
      router.replace("/login?from=register");
    }
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      <h1 className="text-3xl">Create an account</h1>
      <Field id="name" label="Name" hint="Appears on your certificates."><input id="name" name="name" className="field" autoComplete="name" minLength={2} maxLength={60} required /></Field>
      <Field id="email" label="Email address"><input id="email" name="email" type="email" className="field" autoComplete="email" required /></Field>
      <Field id="password" label="Password" hint="At least 12 characters. A few unrelated words work well."><input id="password" name="password" type="password" className="field" autoComplete="new-password" minLength={12} maxLength={128} required aria-describedby="password-hint" /></Field>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <Button type="submit" look="primary" className="w-full" disabled={busy}>{busy ? "Creating account" : "Create account"}</Button>
      <p className="text-[0.95rem] text-muted">Already registered? <Link className={link} href="/login">Sign in</Link>. Read what is stored on the <Link className={link} href="/privacy">privacy page</Link>.</p>
    </form>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async (v) => {
    await authApi("/request-password-reset", { email: v.email, redirectTo: "/reset-password" });
    setSent(true);
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      <h1 className="text-3xl">Reset your password</h1>
      {sent ? <Notice tone="good">If an account uses that address, a link is on its way. It works for 30 minutes.</Notice> : (
        <>
          <Field id="email" label="Email address"><input id="email" name="email" type="email" className="field" autoComplete="email" required /></Field>
          {error ? <Notice tone="bad">{error}</Notice> : null}
          <Button type="submit" look="primary" className="w-full" disabled={busy}>Send reset link</Button>
        </>
      )}
      <p className="text-[0.95rem]"><Link className={link} href="/login">Back to sign in</Link></p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const { busy, error, onSubmit } = useSubmit(async (v) => {
    await authApi("/reset-password", { token, newPassword: v.password });
    router.replace("/login?from=reset");
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      <h1 className="text-3xl">Choose a new password</h1>
      <Field id="password" label="New password" hint="At least 12 characters. You will be signed out on all devices."><input id="password" name="password" type="password" className="field" autoComplete="new-password" minLength={12} maxLength={128} required aria-describedby="password-hint" /></Field>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <Button type="submit" look="primary" className="w-full" disabled={busy}>Save new password</Button>
    </form>
  );
}
