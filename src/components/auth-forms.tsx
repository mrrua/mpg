"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { withNext } from "@/lib/next-page";
import { ErrorNote, Field, Submit } from "./ui";

type Reply = { error: { code?: string; status?: number; message?: string } | null };

function useAuthForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function send(work: () => Promise<Reply>) {
    setPending(true);
    setError("");
    try {
      const { error } = await work();
      if (!error) return true;
      setError(
        error.code === "TOO_MANY_PASSWORDS" && error.message ? error.message
        : error.status === 429 ? "Too many tries. Wait a minute, then try again."
        : error.code === "EMAIL_NOT_VERIFIED" ? "Confirm your email first. We just sent you a new link."
        : error.code === "INVALID_EMAIL_OR_PASSWORD" ? "That email and password don’t match."
        : error.code === "INVALID_TOKEN" ? "That link has expired. Ask for a new one."
        : error.message || "That didn’t work. Try again.",
      );
    } catch {
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
    return false;
  }
  return { pending, error, send };
}

const values = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};
const newPassword = { type: "password", autoComplete: "new-password", required: true, minLength: 10, maxLength: 128, hint: "At least 10 characters." };

/** `next` is where to go afterwards: an invite, or the garage. */
export function LoginForm({ notice, next }: { notice?: string; next?: string }) {
  const { pending, error, send } = useAuthForm();
  const router = useRouter();
  return (
    <form className="space-y-5" onSubmit={async (e) => {
      const v = values(e);
      if (await send(() => authClient.signIn.email({ email: v.email, password: v.password, callbackURL: next ?? "/login" }))) {
        router.push(next ?? "/garage");
        router.refresh();
      }
    }}>
      <h1>Log in</h1>
      {notice && <p className="note-warn">{notice}</p>}
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <ErrorNote>{error}</ErrorNote>
      <Submit className="btn btn-main min-h-14 w-full text-lg" pending={pending} busy="Logging in">Log in</Submit>
      <p className="flex flex-wrap justify-between gap-3">
        <Link className="link link-tap" href={`/signup${withNext(next)}`}>Create an account</Link>
        <Link className="link link-tap" href="/forgot">Forgot your password?</Link>
      </p>
    </form>
  );
}

export function SignupForm({ confirmEmail, next }: { confirmEmail: boolean; next?: string }) {
  const { pending, error, send } = useAuthForm();
  const router = useRouter();
  const [sentTo, setSentTo] = useState("");
  if (sentTo) return <Sent title="Check your email">We sent a link to <strong className="break-words">{sentTo}</strong>. Open it to confirm your address and {next ? "open the invite" : "get into your garage"}.</Sent>;
  return (
    <form className="space-y-5" onSubmit={async (e) => {
      const v = values(e);
      if (await send(() => authClient.signUp.email({ name: v.name, email: v.email, password: v.password, callbackURL: next ?? "/login" }))) {
        if (confirmEmail) return setSentTo(v.email);
        router.push(next ?? "/garage");
        router.refresh();
      }
    }}>
      <h1>Create an account</h1>
      <Field label="Name" name="name" autoComplete="name" required maxLength={80} />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field label="Password" name="password" {...newPassword} />
      <ErrorNote>{error}</ErrorNote>
      <Submit className="btn btn-main min-h-14 w-full text-lg" pending={pending} busy="Creating account">Create account</Submit>
      <p>Already have one? <Link className="link link-tap" href={`/login${withNext(next)}`}>Log in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const { pending, error, send } = useAuthForm();
  const [sentTo, setSentTo] = useState("");
  if (sentTo) return <Sent title="Check your email">If <strong className="break-words">{sentTo}</strong> has an account, a reset link is on its way. It works for 30 minutes.</Sent>;
  return (
    <form className="space-y-5" onSubmit={async (e) => {
      const v = values(e);
      if (await send(() => authClient.requestPasswordReset({ email: v.email, redirectTo: "/reset" }))) setSentTo(v.email);
    }}>
      <h1>Reset your password</h1>
      <p>Enter your email and we’ll send you a link to choose a new one.</p>
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <ErrorNote>{error}</ErrorNote>
      <Submit className="btn btn-main min-h-14 w-full text-lg" pending={pending} busy="Sending">Send reset link</Submit>
      <p><Link className="link link-tap" href="/login">Back to log in</Link></p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { pending, error, send } = useAuthForm();
  const [done, setDone] = useState(false);
  if (done) return (
    <div className="space-y-5">
      <h1>Password changed</h1>
      <p>You’ve been logged out everywhere. Log in with the new password.</p>
      <Link className="btn btn-main min-h-14 w-full text-lg" href="/login">Log in</Link>
    </div>
  );
  return (
    <form className="space-y-5" onSubmit={async (e) => {
      const v = values(e);
      if (await send(() => authClient.resetPassword({ newPassword: v.password, token }))) setDone(true);
    }}>
      <h1>Choose a new password</h1>
      <Field label="New password" name="password" {...newPassword} />
      <ErrorNote>{error}</ErrorNote>
      <Submit className="btn btn-main min-h-14 w-full text-lg" pending={pending} busy="Changing password">Change password</Submit>
    </form>
  );
}

function Sent({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <h1>{title}</h1>
      <p>{children}</p>
      <p>Nothing there after a few minutes? Look in spam, then try again.</p>
      <p><Link className="link link-tap" href="/login">Back to log in</Link></p>
    </div>
  );
}

export function PasswordForm() {
  const { pending, error, send } = useAuthForm();
  const [done, setDone] = useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      const form = e.currentTarget;
      const v = values(e);
      setDone(false);
      if (await send(() => authClient.changePassword({ currentPassword: v.current, newPassword: v.password, revokeOtherSessions: true }))) {
        form.reset();
        setDone(true);
      }
    }}>
      <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
      <Field label="New password" name="password" {...newPassword} />
      <ErrorNote>{error}</ErrorNote>
      <Submit className="btn" pending={pending} busy="Changing password">Change password</Submit>
      <p role="status">{done && "Password changed. Your other devices were logged out."}</p>
    </form>
  );
}

export function DeleteAccountForm() {
  const { pending, error, send } = useAuthForm();
  return (
    <details>
      <summary className="btn btn-danger">Delete account</summary>
      <form className="mt-4 space-y-4" onSubmit={async (e) => {
        const v = values(e);
        if (await send(() => authClient.deleteUser({ password: v.password }))) window.location.assign("/login");
      }}>
        <p>This deletes your account, every vehicle you own and all their history, for anyone you share them with too. Cars others share with you stay with them. It can’t be undone. Export your history from Reports first if you want a copy.</p>
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <ErrorNote>{error}</ErrorNote>
        <Submit className="btn btn-delete" pending={pending} busy="Deleting">Delete everything</Submit>
      </form>
    </details>
  );
}

export function LogoutButton() {
  const { pending, error, send } = useAuthForm();
  return (
    <div>
      <Submit className="btn" pending={pending} busy="Logging out" onClick={async () => { if (await send(() => authClient.signOut())) window.location.assign("/login"); }}>Log out</Submit>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
