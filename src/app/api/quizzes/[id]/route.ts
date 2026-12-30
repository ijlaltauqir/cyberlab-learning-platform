import { idParam, route } from "@/lib/api/route";
import { getQuiz, submitQuiz } from "@/lib/services/quizzes";
import { answersSchema } from "@/lib/validation";

export const GET = route({ params: idParam }, ({ user, params }) => getQuiz(user, params.id));
export const POST = route({ params: idParam, body: answersSchema, limit: { name: "quiz", window: 60, max: 20 } }, ({ user, params, body }) => submitQuiz(user, params.id, body.answers));
