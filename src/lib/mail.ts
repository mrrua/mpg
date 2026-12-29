import "server-only";
import fs from "node:fs";
import nodemailer from "nodemailer";

const brevo = process.env.BREVO_API_KEY && process.env.MAIL_FROM_EMAIL
  ? { key: process.env.BREVO_API_KEY, sender: { email: process.env.MAIL_FROM_EMAIL, name: process.env.MAIL_FROM_NAME || "mpg" } }
  : null;
/** Without email, accounts skip confirmation and passwords can't be reset. Development prints its mail instead. */
export const canSendMail = !!brevo || !!process.env.SMTP_HOST || process.env.NODE_ENV !== "production";

const transport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  : null;

export async function deliver(to: string, subject: string, text: string) {
  if (brevo) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevo.key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: brevo.sender, to: [{ email: to }], subject, textContent: text }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (r.ok) return;
    const { message } = (await r.json().catch(() => ({}))) as { message?: string };
    throw new Error(`Brevo answered ${r.status}${message ? `, ${message}` : ""}`);
  }
  if (transport) {
    await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
    return;
  }
  // These links sign people in, so never write them to a production log.
  if (process.env.NODE_ENV === "production") throw new Error("Email isn’t set up");
  console.log(`\n[mail to ${to}] ${subject}\n${text}\n`);
  if (process.env.MAIL_FILE) fs.appendFileSync(process.env.MAIL_FILE, JSON.stringify({ to, subject, text }) + "\n");
}

/** Sends in the background, so response time doesn't reveal whether an account exists. */
export function sendMail(to: string, subject: string, text: string) {
  deliver(to, subject, text).catch((e) => console.error(`Email "${subject}" was not sent: ${e.message}`));
}
