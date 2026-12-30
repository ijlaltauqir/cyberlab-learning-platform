import { route } from "@/lib/api/route";
import { saveCourse } from "@/lib/services/admin";
import { courseSchema } from "@/lib/validation";

export const POST = route({ permission: "content:write", body: courseSchema }, ({ user, body }) => saveCourse(user, null, body));
