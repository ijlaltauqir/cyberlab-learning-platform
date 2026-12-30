"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-xl px-6 py-24">
      <h1 className="text-3xl">This page could not be loaded</h1>
      <p className="mt-3 text-muted">The problem has been recorded. Your progress is safe.{error.digest ? ` Reference: ${error.digest}` : ""}</p>
      <Button look="primary" className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
