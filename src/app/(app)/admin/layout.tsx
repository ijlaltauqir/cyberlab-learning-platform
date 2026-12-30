import type { ReactNode } from "react";
import { AdminTabs } from "@/components/admin/tabs";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requirePermission("activity:read");
  return <><AdminTabs admin={can(user.role, "users:read")} />{children}</>;
}
