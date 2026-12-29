/** Says at startup whether email will work, so a wrong key shows in the log before someone is waiting for a link. Never prints the key. */
export async function checkMail(env = process.env) {
  if (env.BREVO_API_KEY && !env.MAIL_FROM_EMAIL) return "Email is off: MAIL_FROM_EMAIL is not set.";
  if (!env.BREVO_API_KEY) return env.SMTP_HOST ? "Email goes through SMTP_HOST." : "Email is off: new accounts skip email confirmation and passwords can't be reset.";
  // Brevo gives out two kinds of key, and they look alike.
  if (env.BREVO_API_KEY.startsWith("xsmtpsib-")) return "Email will fail: BREVO_API_KEY is an SMTP key. Create one under API keys instead.";
  try {
    const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY, accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
    if (r.ok) return "Email is on: Brevo accepted the key.";
    const { message } = await r.json().catch(() => ({}));
    return `Email will fail: Brevo answered ${r.status}${message ? `, ${message}` : ""}`;
  } catch (e) {
    return `Email may fail: Brevo couldn't be reached (${e.message}).`;
  }
}
