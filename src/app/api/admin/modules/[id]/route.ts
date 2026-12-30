import { idParam, route } from "@/lib/api/route";
import { remove, saveModule } from "@/lib/services/admin";
import { moduleSchema } from "@/lib/validation";

export const PUT = route({ permission: "content:write", params: idParam, body: moduleSchema }, ({ user, params, body }) => saveModule(user, params.id, body));
export const DELETE = route({ permission: "content:delete", params: idParam }, ({ user, params }) => remove(user, "module", params.id));
