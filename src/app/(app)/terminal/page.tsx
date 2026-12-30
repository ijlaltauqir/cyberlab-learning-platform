import type { Metadata } from "next";
import { commandReference } from "@content/commands";
import { sandboxes } from "@content/sandbox";
import { Practice } from "@/components/learn/practice";
import { PageHead } from "@/components/ui";

export const metadata: Metadata = { title: "Practice terminal" };

export default async function TerminalPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 40) : "";
  return (
    <>
      <PageHead title="Practice terminal">Two imaginary machines that live in your browser. Nothing here is graded, and nothing can be damaged.</PageHead>
      <Practice key={query} machines={sandboxes} commands={commandReference} initialQuery={query} />
    </>
  );
}
