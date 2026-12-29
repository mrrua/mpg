import { afterEach, expect, test, vi } from "vitest";
import { checkMail } from "../../scripts/check-mail.mjs";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

const reply = (status: number, body: object) => vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
async function mail(env: Record<string, string>, fetch = reply(201, { messageId: "x" })) {
  for (const k of ["BREVO_API_KEY", "MAIL_FROM_EMAIL", "MAIL_FROM_NAME", "SMTP_HOST"]) vi.stubEnv(k, env[k] ?? "");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("fetch", fetch);
  vi.resetModules();
  return { ...(await import("@/lib/mail")), fetch };
}
const brevo = { BREVO_API_KEY: "xkeysib-secret", MAIL_FROM_EMAIL: "hi@example.com", MAIL_FROM_NAME: "mpg" };

test("sends through Brevo", async () => {
  const { canSendMail, deliver, fetch } = await mail(brevo);
  expect(canSendMail).toBe(true);
  await deliver("ann@example.com", "Hello", "Line 1\nhttps://mpg.example/x?a=1&b=2");
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("https://api.brevo.com/v3/smtp/email");
  expect(init.headers).toMatchObject({ "api-key": "xkeysib-secret" });
  expect(JSON.parse(init.body as string)).toEqual({
    sender: { email: "hi@example.com", name: "mpg" }, to: [{ email: "ann@example.com" }], subject: "Hello", textContent: "Line 1\nhttps://mpg.example/x?a=1&b=2",
  });
});

test("a refusal says why, without the key", async () => {
  const { deliver } = await mail(brevo, reply(401, { code: "unauthorized", message: "Key not found" }));
  await expect(deliver("ann@example.com", "Hello", "x")).rejects.toThrow("Brevo answered 401, Key not found");
});

test("email is off without a key or a sender", async () => {
  expect((await mail({})).canSendMail).toBe(false);
  expect((await mail({ BREVO_API_KEY: "x" })).canSendMail).toBe(false);
});

test("the startup check", async () => {
  vi.stubGlobal("fetch", reply(200, {}));
  expect(await checkMail(brevo)).toBe("Email is on: Brevo accepted the key.");
  expect(await checkMail({})).toMatch(/^Email is off/);
  expect(await checkMail({ BREVO_API_KEY: "x" })).toMatch(/MAIL_FROM_EMAIL/);
  expect(await checkMail({ ...brevo, BREVO_API_KEY: "xsmtpsib-secret" })).toMatch(/SMTP key/);
  vi.stubGlobal("fetch", reply(401, { message: "Key not found" }));
  const line = await checkMail(brevo);
  expect(line).toBe("Email will fail: Brevo answered 401, Key not found");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  expect(await checkMail(brevo)).toMatch(/couldn't be reached/);
});
