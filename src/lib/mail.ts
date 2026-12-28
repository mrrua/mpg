import "server-only";
import fs from "node:fs";
import nodemailer from "nodemailer";

/** Without email, accounts skip confirmation and passwords can't be reset. Development prints its mail instead. */
export const canSendMail = !!process.env.SMTP_HOST || process.env.NODE_ENV !== "production";

const transport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  : null;

async function deliver(to: string, subject: string, text: string) {
  if (transport) {
    await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
    return;
  }
  // These links sign people in, so never write them to a production log.
  if (process.env.NODE_ENV === "production") throw new Error("SMTP_HOST is not set");
  console.log(`\n[mail to ${to}] ${subject}\n${text}\n`);
  if (process.env.MAIL_FILE) fs.appendFileSync(process.env.MAIL_FILE, JSON.stringify({ to, subject, text }) + "\n");
}

/** Sends in the background, so response time doesn't reveal whether an account exists. */
export function sendMail(to: string, subject: string, text: string) {
  deliver(to, subject, text).catch((e) => console.error(`Email "${subject}" was not sent: ${e.message}`));
}
