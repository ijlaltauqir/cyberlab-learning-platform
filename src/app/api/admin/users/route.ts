import { route } from "@/lib/api/route";
import { listUsers } from "@/lib/services/admin";
import { pageQuery } from "@/lib/validation";

export const GET = route({ permission: "users:read", query: pageQuery }, ({ query }) => listUsers(query.q, query.page));
