import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { SignupForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Create an account" };
export default async function Page() {
  if (await currentUser()) redirect("/garage");
  return <SignupForm />;
}
