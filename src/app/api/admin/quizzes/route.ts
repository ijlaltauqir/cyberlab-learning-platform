import { route } from "@/lib/api/route";
import { saveQuiz } from "@/lib/services/admin";
import { quizSchema } from "@/lib/validation";

export const POST = route({ permission: "content:write", body: quizSchema }, ({ user, body }) => saveQuiz(user, null, body));
