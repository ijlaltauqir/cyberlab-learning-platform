import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from ".";
import { can, type Permission, type Role } from "./permissions";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  goalMinutes: number;
  activePathSlug: string | null;
  createdAt: Date;
};

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const result = await auth().api.getSession({ headers: await headers() });
  return result ? (result.user as unknown as SessionUser) : null;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

/** Pages a role may not use look the same as pages that do not exist. */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) notFound();
  return user;
}
