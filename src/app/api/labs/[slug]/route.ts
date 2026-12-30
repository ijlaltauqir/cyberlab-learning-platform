import { route, slugParam } from "@/lib/api/route";
import { getLabView, submitTask } from "@/lib/services/labs";
import { taskSchema } from "@/lib/validation";

export const GET = route({ params: slugParam }, ({ user, params }) => getLabView(user, params.slug));
export const POST = route({ params: slugParam, body: taskSchema, limit: { name: "lab", window: 60, max: 40 } }, ({ user, params, body: { taskId, ...submission } }) => submitTask(user, params.slug, taskId, submission));
