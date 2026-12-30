import { idParam, route } from "@/lib/api/route";
import { remove, saveLesson } from "@/lib/services/admin";
import { lessonSchema } from "@/lib/validation";

export const PUT = route({ permission: "content:write", params: idParam, body: lessonSchema }, ({ user, params, body }) => saveLesson(user, params.id, body));
export const DELETE = route({ permission: "content:delete", params: idParam }, ({ user, params }) => remove(user, "lesson", params.id));
