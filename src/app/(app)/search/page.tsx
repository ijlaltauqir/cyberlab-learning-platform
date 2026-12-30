import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { search } from "@/lib/services/search";

export const metadata: Metadata = { title: "Search" };
const NAMES = { module: "Module", lesson: "Lesson", lab: "Lab", command: "Command" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const user = await requireUser();
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 80);
  const hits = await search(user, q);
  return (
    <>
      <PageHead title={q ? `Results for "${q}"` : "Search"}>{q.length < 2 ? "Type at least two characters in the search box above." : `${hits.length} result${hits.length === 1 ? "" : "s"}`}</PageHead>
      {q.length >= 2 && !hits.length ? <Empty title="Nothing found">Try a shorter or more general word, such as DNS, permission or phishing.</Empty> : null}
      <ul>{hits.map((h) => <li key={h.type + h.href} className="border-b border-line"><Link href={h.href} className="group grid gap-x-6 py-4 sm:grid-cols-[6rem_minmax(0,1fr)]"><span className="text-sm text-muted sm:pt-0.5">{NAMES[h.type]}</span><span><span className="flex items-center gap-2 font-semibold group-hover:text-accent">{h.title}{h.locked ? <Lock aria-label="Locked" className="size-3.5 text-muted" /> : null}</span><span className="text-[0.95rem] text-soft">{h.detail}</span></span></Link></li>)}</ul>
    </>
  );
}
