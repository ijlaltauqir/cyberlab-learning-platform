import { idParam, route } from "@/lib/api/route";
import { remove, saveQuiz } from "@/lib/services/admin";
import { quizSchema } from "@/lib/validation";

export const PUT = route({ permission: "content:write", params: idParam, body: quizSchema }, ({ user, params, body }) => saveQuiz(user, params.id, body));
export const DELETE = route({ permission: "content:delete", params: idParam }, ({ user, params }) => remove(user, "quiz", params.id));
