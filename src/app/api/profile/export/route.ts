import { route } from "@/lib/api/route";
import { exportData } from "@/lib/services/profile";

export const GET = route({ limit: { name: "export", window: 3600, max: 10 } }, ({ user }) => exportData(user));
