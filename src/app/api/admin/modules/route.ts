import { route } from "@/lib/api/route";
import { saveModule } from "@/lib/services/admin";
import { moduleSchema } from "@/lib/validation";

export const POST = route({ permission: "content:write", body: moduleSchema }, ({ user, body }) => saveModule(user, null, body));
