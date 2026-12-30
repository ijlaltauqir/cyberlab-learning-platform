"use client";

import { Bookmark, Flag } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, messageOf } from "@/lib/client-api";
import { Button, cx, Field, Notice } from "@/components/ui";

export function BookmarkButton({ lessonId, initial }: { lessonId: number; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // "Bookmarked" appears once the server has saved it, and leaving the page does not cancel the request.
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/lessons/${lessonId}/bookmark`, { method: on ? "DELETE" : "PUT", keepalive: true });
      setOn(!on);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button look="quiet" aria-pressed={on} onClick={toggle} disabled={busy}><Bookmark aria-hidden className={cx("size-4", on && "fill-accent text-accent")} />{on ? "Bookmarked" : "Bookmark"}</Button>
      {error ? <span role="alert" className="text-sm text-bad">{error}</span> : null}
    </>
  );
}

export function CompleteButton({ lessonId }: { lessonId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    try {
      await api(`/lessons/${lessonId}/complete`, { method: "POST" });
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return <div><Button look="primary" onClick={run} disabled={busy}>Mark lesson as complete</Button>{error ? <Notice tone="bad" className="mt-3">{error}</Notice> : null}</div>;
}

export function ReportIssue() {
  const dialog = useRef<HTMLDialogElement>(null);
  const location = usePathname();
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setStatus("busy");
    setError(null);
    try {
      await api("/issues", { method: "POST", body: { location, message } });
      setStatus("sent");
      setMessage("");
    } catch (e) {
      setError(messageOf(e));
      setStatus("idle");
    }
  };
  return (
    <>
      <Button look="quiet" onClick={() => { setStatus("idle"); dialog.current?.showModal(); }}><Flag aria-hidden className="size-4" />Report a problem</Button>
      <dialog ref={dialog} aria-labelledby="report-title" className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-panel border border-edge bg-panel p-6 text-ink">
        <h2 id="report-title" className="text-xl">Report a problem on this page</h2>
        {status === "sent" ? (
          <div className="mt-4 space-y-4"><Notice tone="good">Report sent. An instructor will review it.</Notice><Button onClick={() => dialog.current?.close()}>Close</Button></div>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <Field id="report-message" label="What is wrong?" hint="For example a mistake in the text, or an answer that should be accepted." error={error}>
              <textarea id="report-message" className="field min-h-28" value={message} onChange={(e) => setMessage(e.target.value)} minLength={10} maxLength={2000} required />
            </Field>
            <div className="flex gap-2"><Button type="submit" look="primary" disabled={status === "busy"}>Send report</Button><Button look="quiet" onClick={() => dialog.current?.close()}>Cancel</Button></div>
          </form>
        )}
      </dialog>
    </>
  );
}
