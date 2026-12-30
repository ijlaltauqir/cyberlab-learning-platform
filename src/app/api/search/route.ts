import { route } from "@/lib/api/route";
import { search } from "@/lib/services/search";
import { searchQuery } from "@/lib/validation";

export const GET = route({ query: searchQuery, limit: { name: "search", window: 60, max: 60 } }, ({ user, query }) => search(user, query.q));
