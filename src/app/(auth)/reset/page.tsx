import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (typeof token === "string" && token) return <ResetForm token={token} />;
  return (
    <div className="space-y-5">
      <h1>That link has expired</h1>
      <p>Reset links work once, for 30 minutes.</p>
      <Link className="btn btn-main w-full" href="/forgot">Send a new link</Link>
    </div>
  );
}
