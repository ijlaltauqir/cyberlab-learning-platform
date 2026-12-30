"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, messageOf } from "@/lib/client-api";
import { Button } from "@/components/ui";

export function ChoosePath({ slug, active }: { slug: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (active) return <p className="text-[0.95rem] font-semibold text-accent">Your current path</p>;
  const choose = async () => {
    setBusy(true);
    try {
      await api("/profile", { method: "PATCH", body: { activePathSlug: slug } });
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return <div><Button onClick={choose} disabled={busy}>Follow this path</Button>{error ? <p role="alert" className="mt-1 text-sm text-bad">{error}</p> : null}</div>;
}
