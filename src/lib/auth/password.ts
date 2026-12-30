import { hash, verify } from "@node-rs/argon2";

/** Argon2id with OWASP's recommended minimum: 19 MiB, 2 iterations, 1 lane. */
const OPTIONS = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string) => hash(password, OPTIONS);

export async function verifyPassword({ hash: stored, password }: { hash: string; password: string }) {
  try {
    return await verify(stored, password, OPTIONS);
  } catch {
    return false;
  }
}

const COMMON = [
  "password", "qwerty", "letmein", "welcome", "iloveyou", "admin", "abc123", "cyberlab", "changeme", "1234567890",
];

/** Returns a reason when the password is easy to guess. Length does most of the work, as NIST SP 800-63B advises. */
export function weakPasswordReason(password: string, context: string[] = []): string | null {
  const lower = password.toLowerCase();
  if (password.length < 12) return "Use at least 12 characters.";
  if (password.length > 128) return "Use at most 128 characters.";
  if (new Set(lower).size < 5) return "Use more than a few different characters.";
  const stripped = lower.replace(/[^a-z]/g, "");
  if (COMMON.some((c) => stripped === c || lower === c || lower.replace(/[\d\W_]+$/g, "") === c)) {
    return "This is a variation of a very common password.";
  }
  if (context.some((c) => c.length >= 4 && lower.includes(c.toLowerCase()))) {
    return "Leave your name and email address out of the password.";
  }
  return null;
}
