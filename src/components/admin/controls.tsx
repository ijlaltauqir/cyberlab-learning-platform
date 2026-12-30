"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, messageOf } from "@/lib/client-api";
import { Button } from "@/components/ui";

export function RoleSelect({ userId, name, role }: { userId: string; name: string; role: string }) {
  const router = useRouter();
  const [value, setValue] = useState(role);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/users/${userId}/role`, { method: "PUT", body: { role: value } });
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
      setValue(role);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <div className="flex gap-2">
        <select aria-label={`Role of ${name}`} className="field w-40 py-1.5" value={value} onChange={(e) => setValue(e.target.value)}><option value="student">Student</option><option value="instructor">Instructor</option><option value="admin">Administrator</option></select>
        {value !== role ? <Button look="primary" onClick={save} disabled={busy}>Change role</Button> : null}
      </div>
      {error ? <p role="alert" className="mt-1 text-sm text-bad">{error}</p> : null}
    </div>
  );
}

export function IssueActions({ id, status }: { id: number; status: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = async (next: string) => {
    setBusy(true);
    try {
      await api(`/admin/issues/${id}`, { method: "PATCH", body: { status: next } });
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return <div className="flex flex-wrap gap-2">{status === "open" ? <><Button disabled={busy} onClick={() => set("resolved")}>Mark as resolved</Button><Button look="quiet" disabled={busy} onClick={() => set("dismissed")}>Dismiss</Button></> : <Button look="quiet" disabled={busy} onClick={() => set("open")}>Reopen</Button>}{error ? <p role="alert" className="w-full text-sm text-bad">{error}</p> : null}</div>;
}
