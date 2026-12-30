import { idParam, route } from "@/lib/api/route";
import { completeLesson } from "@/lib/services/progress";

export const POST = route({ params: idParam }, ({ user, params }) => completeLesson(user, params.id));
