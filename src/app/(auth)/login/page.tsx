import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/forms";
import { getUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };
const NOTICES: Record<string, string> = {
  register: "Your request was received. Sign in to continue. If the address was already registered, use the password you chose then.",
  verify: "Check your inbox and open the link to confirm your address. Then sign in.",
  reset: "Your password was changed. Sign in with the new one.",
  deleted: "Your account and learning history were deleted.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  if (await getUser()) redirect("/dashboard");
  const { from } = await searchParams;
  return <LoginForm notice={typeof from === "string" && Object.hasOwn(NOTICES, from) ? NOTICES[from]! : null} />;
}
