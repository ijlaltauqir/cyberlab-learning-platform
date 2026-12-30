import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth/forms";
import { LinkButton, Notice } from "@/components/ui";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Reset your password" };

export default function Forgot() {
  const e = env();
  if (e.mailEnabled || e.NODE_ENV === "development") return <ForgotForm />;
  return (
    <div className="space-y-5">
      <h1 className="text-3xl">Reset your password</h1>
      <Notice tone="warn">This site cannot send email yet, so passwords cannot be reset online. If you are still signed in on another device, change it under Settings there.</Notice>
      <LinkButton href="/login">Back to sign in</LinkButton>
    </div>
  );
}
