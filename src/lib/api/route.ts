import { NextResponse } from "next/server";
import { z, type ZodType } from "zod";
import { auth } from "@/lib/auth";
import { can, type Permission } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { consume, type LimitRule } from "@/lib/security/rate-limit";
import { safeMessage } from "@/lib/security/safe-error";
import { ApiError } from "./errors";

const MAX_BODY_BYTES = 256 * 1024;

type Options<B extends ZodType, P extends ZodType, Q extends ZodType> = {
  permission?: Permission;
  body?: B;
  params?: P;
  query?: Q;
  /** Per-user limit. Defaults to 120 requests a minute. */
  limit?: LimitRule & { name: string };
};

type Context<B extends ZodType, P extends ZodType, Q extends ZodType> = {
  user: SessionUser;
  body: z.output<B>;
  params: z.output<P>;
  query: z.output<Q>;
};

function errorResponse(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== env().APP_URL) {
    throw new ApiError(403, "bad_origin", "This request did not come from CyberLab.");
  }
}

async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new ApiError(415, "unsupported_type", "Send the request as application/json.");
  }
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new ApiError(413, "too_large", "The request is too large.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new ApiError(400, "invalid_json", "The request is not valid JSON.");
  }
}

function parse<T extends ZodType>(schema: T | undefined, value: unknown): z.output<T> {
  if (!schema) return undefined as z.output<T>;
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    const path = first?.path.join(".");
    throw new ApiError(400, "invalid_input", `${path ? `${path}: ` : ""}${first?.message ?? "Invalid input"}`);
  }
  return result.data;
}

/**
 * Every application endpoint is built here, so authentication, permission checks, origin checks,
 * rate limits, size limits and validation cannot be forgotten on a single route.
 */
export function route<B extends ZodType, P extends ZodType, Q extends ZodType>(
  options: Options<B, P, Q>,
  handler: (ctx: Context<B, P, Q>) => Promise<unknown>,
) {
  return async (request: Request, segment: { params: Promise<Record<string, string>> }) => {
    try {
      const mutating = request.method !== "GET" && request.method !== "HEAD";
      if (mutating) assertSameOrigin(request);

      const session = await auth().api.getSession({ headers: request.headers });
      if (!session) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
      const user = session.user as unknown as SessionUser;

      const limit = options.limit ?? { name: "api", window: 60, max: 120 };
      const usage = await consume(`${limit.name}:${user.id}`, limit);
      if (!usage.allowed) {
        throw new ApiError(429, "rate_limited", "Too many requests. Wait a moment and try again.", {
          "Retry-After": String(usage.retryAfter),
        });
      }

      // Checked after the limit, so probing for permitted endpoints is throttled too.
      if (options.permission && !can(user.role, options.permission)) {
        throw new ApiError(403, "forbidden", "Your role does not allow this.");
      }

      const params = parse(options.params, await segment.params);
      const query = parse(options.query, Object.fromEntries(new URL(request.url).searchParams));
      const body = parse(options.body, options.body ? await readJson(request) : undefined);
      const data = await handler({ user, body, params, query });
      return NextResponse.json({ data: data ?? null });
    } catch (error) {
      if (error instanceof ApiError) return errorResponse(error.status, error.code, error.message, error.headers);
      const id = crypto.randomUUID();
      console.error(
        JSON.stringify({
          level: "error",
          event: "api_error",
          id,
          path: new URL(request.url).pathname,
          message: safeMessage(error),
        }),
      );
      return errorResponse(500, "server_error", `Something failed on our side. Reference: ${id}`);
    }
  };
}

export const idParam = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
export const slugParam = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,80}$/) });
