import "server-only";
import type { MailMessage, Mailer } from "@/domain/requests/store";

/*
 * Outgoing email for call requests. Production: the Resend REST API with a
 * send-only key (RESEND_API_KEY, server-side only). Local and e2e: Mailpit's
 * HTTP send API, so messages show up next to the sign-in codes.
 */

const FROM = { name: "CallMeNow", email: "no-reply@mail.nohred.com" };

class ResendMailer implements Mailer {
  constructor(private readonly key: string) {}
  async send(message: MailMessage) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      body: JSON.stringify({
        from: `${FROM.name} <${FROM.email}>`,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend answered ${res.status}`);
  }
}

class MailpitMailer implements Mailer {
  constructor(private readonly url: string) {}
  async send(message: MailMessage) {
    const res = await fetch(`${this.url}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Name: FROM.name, Email: FROM.email },
        To: [{ Email: message.to }],
        Subject: message.subject,
        Text: message.text,
        HTML: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Mailpit answered ${res.status}`);
  }
}

/** The mailer for this environment, or undefined when none is configured. */
export function getMailer(): Mailer | undefined {
  const key = process.env.RESEND_API_KEY;
  if (key) return new ResendMailer(key);
  if (process.env.MAILPIT_URL) return new MailpitMailer(process.env.MAILPIT_URL);
  return undefined;
}
