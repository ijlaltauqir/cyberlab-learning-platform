export class RequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function send(url: string, method: string, body?: unknown, keepalive = false): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method, keepalive, credentials: "same-origin", headers: body === undefined ? {} : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new RequestError("CyberLab could not be reached. Check your connection and try again.", 0);
  }
  const json = (await res.json().catch(() => null)) as { data?: unknown; error?: { message?: string }; message?: string } | null;
  if (!res.ok) throw new RequestError(json?.error?.message ?? json?.message ?? "Something went wrong. Try again.", res.status);
  return json;
}

export async function api<T>(path: string, options: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; keepalive?: boolean } = {}): Promise<T> {
  const json = (await send(`/api${path}`, options.method ?? "GET", options.body, options.keepalive)) as { data: T };
  return json.data;
}

/** Better Auth endpoints use their own response shape. */
export const authApi = (path: string, body: unknown = {}) => send(`/api/auth${path}`, "POST", body);

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");
