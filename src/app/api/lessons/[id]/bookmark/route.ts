import { idParam, route } from "@/lib/api/route";
import { toggleBookmark } from "@/lib/services/progress";

export const PUT = route({ params: idParam }, ({ user, params }) => toggleBookmark(user, params.id, true));
export const DELETE = route({ params: idParam }, ({ user, params }) => toggleBookmark(user, params.id, false));
