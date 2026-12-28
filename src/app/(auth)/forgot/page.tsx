import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ForgotForm } from "@/components/auth-forms";
import { canSendMail } from "@/lib/mail";

export const metadata: Metadata = { title: "Reset your password" };

export default async function Page() {
  await connection(); // Email is set up when the app starts, not when it's built.
  if (canSendMail) return <ForgotForm />;
  return (
    <div className="space-y-5">
      <h1>Password resets aren’t available yet</h1>
      <p>mpg can’t send email yet, so there’s no way to send you a reset link.</p>
      <p><Link className="link link-tap" href="/login">Back to log in</Link></p>
    </div>
  );
}
