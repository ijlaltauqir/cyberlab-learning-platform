import { idParam, route } from "@/lib/api/route";
import { setIssueStatus } from "@/lib/services/admin";
import { issueStatusSchema } from "@/lib/validation";

export const PATCH = route({ permission: "issues:manage", params: idParam, body: issueStatusSchema }, ({ user, params, body }) => setIssueStatus(user, params.id, body.status));
