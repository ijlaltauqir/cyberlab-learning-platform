export const ROLES = ["student", "instructor", "admin"] as const;
export type Role = (typeof ROLES)[number];

const GRANTS = {
  "content:write": ["instructor", "admin"],
  "content:delete": ["admin"],
  "content:preview": ["instructor", "admin"],
  "issues:manage": ["instructor", "admin"],
  "activity:read": ["instructor", "admin"],
  "users:read": ["admin"],
  "users:manage": ["admin"],
  "audit:read": ["admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof GRANTS;

/** The only place that decides what a role may do. Unknown roles get nothing. */
export function can(role: string | null | undefined, permission: Permission): boolean {
  return (GRANTS[permission] as readonly string[]).includes(role ?? "");
}
