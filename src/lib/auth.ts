import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { attemptKey, clearAttempts, startAttempt } from "./login-limit";
import { canSendMail, sendMail } from "./mail";
import { nextPage, PATH_HEADER, withNext } from "./next-page";
import { deleteUserCars } from "./store";

const PRIVATE_NETWORKS = "10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.0/8,::1/128,fc00::/7";

type Ctx = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];
const accountId = (email: string) => createHash("sha256").update(email.toLowerCase()).digest("hex");
const deviceCookie = (ctx: Ctx) => ctx.context.createAuthCookie("device", { maxAge: 60 * 60 * 24 * 365 });

/** This browser's own id, if it has logged in to this account before. The cookie is signed, so it can't be made up. */
async function knownDevice(ctx: Ctx, email: string) {
  const value = await ctx.getSignedCookie(deviceCookie(ctx).name, ctx.context.secret);
  return value && value.endsWith(`.${accountId(email)}`) ? value : null;
}

export const auth = betterAuth({
  appName: "mpg",
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET || (process.env.NODE_ENV === "production" ? undefined : "development-only-secret-not-for-real-use"),
  telemetry: { enabled: false },
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: canSendMail,
    minPasswordLength: 10,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 30,
    onPasswordReset: async ({ user }) => clearAttempts(attemptKey(user.email)),
    sendResetPassword: async ({ user, url }) =>
      sendMail(
        user.email,
        "Reset your mpg password",
        `Choose a new password here:\n${url}\n\nThe link works for 30 minutes. If you didn't ask for this, ignore this email and your password stays the same.`,
      ),
  },
  emailVerification: {
    sendOnSignUp: canSendMail,
    sendOnSignIn: canSendMail,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) =>
      sendMail(user.email, "Confirm your email for mpg", `Confirm your email to open your garage:\n${url}\n\nIf you didn't create an account, ignore this email.`),
  },
  // Renewed whenever the app is opened, by components/keep-login. Long enough for people who only log fill-ups.
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
  user: { deleteUser: { enabled: true, beforeDelete: async (user) => deleteUserCars(user.id) } },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email" || typeof ctx.body?.email !== "string") return;
      const wait = Math.ceil(startAttempt(attemptKey(ctx.body.email, await knownDevice(ctx, ctx.body.email))) / 60_000);
      if (!wait) return;
      throw new APIError("TOO_MANY_REQUESTS", {
        code: "TOO_MANY_PASSWORDS",
        message: `Too many wrong passwords for this account. Try again in ${wait} ${wait === 1 ? "minute" : "minutes"}${canSendMail ? ", or reset your password" : ""}.`,
      });
    }),
    after: createAuthMiddleware(async (ctx) => {
      const { returned, newSession } = ctx.context;
      if (ctx.path === "/sign-in/email" && typeof ctx.body?.email === "string") {
        // An unconfirmed email is only mentioned once the password was right.
        const right = newSession || (returned instanceof APIError && returned.body?.code === "EMAIL_NOT_VERIFIED");
        if (right) clearAttempts(attemptKey(ctx.body.email, await knownDevice(ctx, ctx.body.email)));
      }
      if (!newSession || (await knownDevice(ctx, newSession.user.email))) return;
      const { name, attributes } = deviceCookie(ctx);
      await ctx.setSignedCookie(name, `${randomUUID()}.${accountId(newSession.user.email)}`, ctx.context.secret, attributes);
    }),
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    customRules: { "/sign-up/email": { window: 600, max: 10 }, "/request-password-reset": { window: 600, max: 5 } },
  },
  advanced: {
    ipAddress: { trustedProxies: (process.env.TRUSTED_PROXIES || PRIVATE_NETWORKS).split(",").map((s) => s.trim()) },
  },
});

/** Pages can't set cookies. Renewing here would move the date in the database but not in the browser, which then logs people out anyway. */
export const currentUser = cache(async () => (await auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } }))?.user ?? null);

export async function requireUser() {
  const user = await currentUser();
  if (user) return user;
  const path = nextPage((await headers()).get(PATH_HEADER));
  // The garage is where logging in leads anyway.
  redirect(`/login${withNext(path === "/garage" ? undefined : path)}`);
}
