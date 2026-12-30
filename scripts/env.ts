import { existsSync } from "node:fs";

/** Real environment variables win over the local file. */
if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
