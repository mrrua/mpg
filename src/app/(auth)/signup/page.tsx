import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { canSendMail } from "@/lib/mail";
import { invitePage } from "@/lib/next-page";
import { SignupForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = invitePage((await searchParams).next);
  if (await currentUser()) redirect(next ?? "/garage");
  return <SignupForm next={next} confirmEmail={canSendMail} />;
}
