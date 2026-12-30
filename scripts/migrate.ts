import "./env";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { closeDb, getDb } from "@/lib/db";

await migrate(getDb(), { migrationsFolder: "drizzle" });
console.log("Database schema is up to date.");
await closeDb();
