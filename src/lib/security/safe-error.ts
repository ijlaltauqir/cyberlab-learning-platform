/**
 * A log line for an error without personal data. Database errors quote the full statement and its
 * parameters, which can include email addresses, so only their code and short reason are kept.
 */
export function safeMessage(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  const cause = error.cause as { code?: string; message?: string } | undefined;
  if (error.message.startsWith("Failed query")) return `database error ${cause?.code ?? ""}: ${(cause?.message ?? "unknown").replace(/"[^"]*"/g, '"..."')}`.slice(0, 200);
  return error.message.slice(0, 300);
}
