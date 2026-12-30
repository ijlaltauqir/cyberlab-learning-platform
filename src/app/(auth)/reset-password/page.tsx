import type { Metadata } from "next";
import { ResetForm } from "@/components/auth/forms";
import { LinkButton, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string | string[]; error?: string }> }) {
  const { token, error } = await searchParams;
  if (typeof token !== "string" || error) {
    return <div className="space-y-5"><h1 className="text-3xl">Choose a new password</h1><Notice tone="bad">This link is incomplete, already used or expired. Request a new one.</Notice><LinkButton look="primary" href="/forgot-password">Request a new link</LinkButton></div>;
  }
  return <ResetForm token={token} />;
}
