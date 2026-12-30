import { route } from "@/lib/api/route";
import { createIssue } from "@/lib/services/admin";
import { issueSchema } from "@/lib/validation";

export const POST = route({ body: issueSchema, limit: { name: "issue", window: 3600, max: 10 } }, ({ user, body }) => createIssue(user, body));
