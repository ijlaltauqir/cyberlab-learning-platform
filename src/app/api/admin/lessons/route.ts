import { route } from "@/lib/api/route";
import { saveLesson } from "@/lib/services/admin";
import { lessonSchema } from "@/lib/validation";

export const POST = route({ permission: "content:write", body: lessonSchema }, ({ user, body }) => saveLesson(user, null, body));
