import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/forms";
import { getUser } from "@/lib/auth/session";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Create an account" };

export default async function Register() {
  if (await getUser()) redirect("/dashboard");
  return <RegisterForm mailEnabled={env().mailEnabled} />;
}
