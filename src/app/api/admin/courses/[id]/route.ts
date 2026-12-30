import { idParam, route } from "@/lib/api/route";
import { remove, saveCourse } from "@/lib/services/admin";
import { courseSchema } from "@/lib/validation";

export const PUT = route({ permission: "content:write", params: idParam, body: courseSchema }, ({ user, params, body }) => saveCourse(user, params.id, body));
export const DELETE = route({ permission: "content:delete", params: idParam }, ({ user, params }) => remove(user, "course", params.id));
