import { z } from "zod";

const optional = z.string().trim().transform((v) => v || undefined).optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: optional,
  VERCEL_PROJECT_PRODUCTION_URL: optional,
  RESEND_API_KEY: optional,
  MAIL_FROM: optional,
});

let cached: (z.infer<typeof schema> & { APP_URL: string; mailEnabled: boolean }) | undefined;

/** Read lazily, so `next build` does not need production secrets. */
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Names only: never echo the values.
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${process.env[String(i.path[0])] === undefined ? "is not set" : i.message}`).join("; ")}`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === "production" && e.BETTER_AUTH_SECRET.startsWith("replace-with")) {
    throw new Error("Invalid environment: BETTER_AUTH_SECRET still has the placeholder value");
  }
  const APP_URL = (
    e.BETTER_AUTH_URL ??
    (e.VERCEL_PROJECT_PRODUCTION_URL ? `https://${e.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  ).replace(/\/$/, "");
  cached = { ...e, APP_URL, mailEnabled: Boolean(e.RESEND_API_KEY && e.MAIL_FROM) };
  return cached;
}
