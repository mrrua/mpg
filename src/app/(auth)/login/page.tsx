import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { nextPage } from "@/lib/next-page";
import { LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next: asked } = await searchParams;
  const next = nextPage(asked);
  if (await currentUser()) redirect(next ?? "/garage");
  return <LoginForm next={next} notice={error ? "That confirmation link has expired. Log in and we’ll send a new one." : undefined} />;
}
