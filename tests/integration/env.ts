import { afterAll } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://cyberlab:cyberlab_local@127.0.0.1:5433/cyberlab_test";
process.env.BETTER_AUTH_SECRET = "integration-tests-only-secret-0123456789";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.RESEND_API_KEY = "";
process.env.MAIL_FROM = "";

afterAll(async () => {
  const { closeDb } = await import("@/lib/db");
  await closeDb();
});
