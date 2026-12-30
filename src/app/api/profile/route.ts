import { route } from "@/lib/api/route";
import { updateProfile } from "@/lib/services/profile";
import { profileSchema } from "@/lib/validation";

export const PATCH = route({ body: profileSchema }, ({ user, body }) => updateProfile(user, body));
