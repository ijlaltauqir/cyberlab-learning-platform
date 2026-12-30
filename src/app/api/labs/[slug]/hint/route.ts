import { route, slugParam } from "@/lib/api/route";
import { revealHint } from "@/lib/services/labs";
import { hintSchema } from "@/lib/validation";

export const POST = route({ params: slugParam, body: hintSchema }, ({ user, params, body }) => revealHint(user, params.slug, body.taskId));
