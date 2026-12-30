import { env } from "@/lib/env";

type Mail = { to: string; subject: string; text: string };

/** Sends through Resend's HTTP API. In development without a provider, prints the message instead. */
export async function sendMail(mail: Mail) {
  const e = env();
  if (!e.mailEnabled) {
    if (e.NODE_ENV === "development") console.info(`[mail:dev] ${mail.subject}\n${mail.text}`);
    else console.warn(JSON.stringify({ level: "warn", event: "mail_skipped", reason: "no mail provider configured" }));
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: e.MAIL_FROM, to: mail.to, subject: mail.subject, text: mail.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) console.error(JSON.stringify({ level: "error", event: "mail_failed", status: res.status }));
}
