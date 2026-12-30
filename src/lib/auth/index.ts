import { createHash } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { consume } from "@/lib/security/rate-limit";
import { hashPassword, verifyPassword, weakPasswordReason } from "./password";

const HOUR = 3600;

const digest = (value: string) => createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);

function build() {
  const e = env();
  const secure = e.APP_URL.startsWith("https://");
  return betterAuth({
    appName: "CyberLab",
    baseURL: e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    trustedOrigins: [e.APP_URL],
    telemetry: { enabled: false },
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    user: {
      additionalFields: {
        // input: false means a sign-up or update request can never set these.
        role: { type: "string", required: false, defaultValue: "student", input: false },
        goalMinutes: { type: "number", required: false, defaultValue: 20, input: false },
        activePathSlug: { type: "string", required: false, input: false },
      },
      deleteUser: { enabled: true },
    },
    session: {
      expiresIn: 7 * 24 * HOUR,
      updateAge: 24 * HOUR,
      // No cookie cache: a revoked session or changed role takes effect on the next request.
      cookieCache: { enabled: false },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      // With auto sign-in off, signing up with a taken address returns the same response as a new one.
      autoSignIn: false,
      requireEmailVerification: e.mailEnabled,
      password: { hash: hashPassword, verify: verifyPassword },
      resetPasswordTokenExpiresIn: HOUR / 2,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendMail({
          to: user.email,
          subject: "Reset your CyberLab password",
          text: `Someone asked to reset the password for this CyberLab account.\n\nOpen this link within 30 minutes to choose a new one:\n${url}\n\nIf it was not you, ignore this message. Your password has not changed.`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: e.mailEnabled,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await sendMail({
          to: user.email,
          subject: "Confirm your CyberLab email address",
          text: `Open this link to confirm your email address:\n${url}`,
        });
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customStorage: { consume: (key, rule) => consume(`auth:${key}`, rule) },
      customRules: {
        // Per-address limits leave room for a whole class behind one NAT; the per-account limit below is stricter.
        "/sign-in/email": { window: 60, max: 40 },
        "/sign-up/email": { window: 600, max: 60 },
        "/request-password-reset": { window: 600, max: 5 },
        "/reset-password": { window: 600, max: 10 },
        "/change-password": { window: 600, max: 10 },
        "/delete-user": { window: 600, max: 5 },
      },
    },
    // Profile changes go through our own validated endpoint.
    disabledPaths: ["/update-user", "/change-email", "/update-session"],
    advanced: {
      cookiePrefix: "cyberlab",
      // Explicit on purpose: the library disables both checks by itself when a TEST variable is set.
      disableCSRFCheck: false,
      disableOriginCheck: false,
      useSecureCookies: secure,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure, path: "/" },
      // Vercel sets x-real-ip itself, so a client cannot spoof it there.
      ipAddress: { ipAddressHeaders: [process.env.TRUSTED_IP_HEADER || "x-real-ip"] },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const body = (ctx.body ?? {}) as Record<string, unknown>;
        const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");

        if (ctx.path === "/sign-in/email") {
          // Per-account limit, so rotating IP addresses does not help a password guesser.
          const result = await consume(`login:${digest(text("email"))}`, { window: 900, max: 10 });
          if (!result.allowed) {
            throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Try again in a few minutes." });
          }
        }
        if (ctx.path === "/sign-up/email") {
          const name = text("name").trim();
          if (name.length < 2 || name.length > 60 || /[<>\u0000-\u001f]/.test(name)) {
            throw new APIError("BAD_REQUEST", { message: "Enter a name between 2 and 60 characters, without < or >." });
          }
          const reason = weakPasswordReason(text("password"), [name, text("email").split("@")[0] ?? ""]);
          if (reason) throw new APIError("BAD_REQUEST", { message: reason });
        }
        if (ctx.path === "/reset-password" || ctx.path === "/change-password") {
          const reason = weakPasswordReason(text("newPassword"));
          if (reason) throw new APIError("BAD_REQUEST", { message: reason });
        }
        if (ctx.path === "/delete-user" && !text("password")) {
          throw new APIError("BAD_REQUEST", { message: "Enter your password to delete the account." });
        }
      }),
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof build> | undefined;
export const auth = () => (instance ??= build());
