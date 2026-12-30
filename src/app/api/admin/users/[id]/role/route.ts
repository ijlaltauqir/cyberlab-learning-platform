import { z } from "zod";
import { route } from "@/lib/api/route";
import { setRole } from "@/lib/services/admin";
import { userRoleSchema } from "@/lib/validation";

const params = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/) });

export const PUT = route({ permission: "users:manage", params, body: userRoleSchema }, ({ user, params: { id }, body }) => setRole(user, id, body.role));
