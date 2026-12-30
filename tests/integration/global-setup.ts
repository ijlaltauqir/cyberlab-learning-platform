import { execFileSync } from "node:child_process";
import { Client } from "pg";

/** Rebuilds the test database from the real migrations and content. Refuses to touch anything else. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://cyberlab:cyberlab_local@127.0.0.1:5433/cyberlab_test";
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("The integration tests only run on a database whose name ends in _test.");
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
  await client.end();
  const env = { ...process.env, DATABASE_URL: url, BETTER_AUTH_SECRET: "integration-tests-only-secret-0123456789" };
  for (const script of ["scripts/migrate.ts", "scripts/seed.ts"]) execFileSync("npx", ["tsx", script], { env, stdio: "pipe" });
}
