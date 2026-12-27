import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUser()) redirect("/garage");
  const { error } = await searchParams;
  return <LoginForm notice={error ? "That confirmation link has expired. Log in and we’ll send a new one." : undefined} />;
}
