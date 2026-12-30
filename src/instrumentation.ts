import type { Instrumentation } from "next";
import { safeMessage } from "@/lib/security/safe-error";

/** Records unhandled server errors without request bodies, headers or user details. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const message = safeMessage(error);
  const digest = typeof error === "object" && error && "digest" in error ? String(error.digest) : null;
  console.error(JSON.stringify({ level: "error", event: "unhandled", route: context.routePath, method: request.method, digest, message }));
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { db, schema } = await import("@/lib/db");
    await db.insert(schema.errorEvent).values({ digest, route: context.routePath, message });
  } catch {
    // The log line above is enough when the database itself is the problem.
  }
};
