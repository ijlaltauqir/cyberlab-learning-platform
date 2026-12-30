import "./env";
import { closeDb } from "@/lib/db";
import { syncContent } from "@/lib/content/sync";

const overwrite = process.argv.includes("--overwrite");
const added = await syncContent({ overwrite });
console.log(overwrite ? "Repository content replaced the curriculum." : `Added ${added.courses} courses, ${added.modules} modules and ${added.lessons} lessons.`);
await closeDb();
