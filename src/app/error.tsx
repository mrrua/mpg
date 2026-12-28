"use client";
import { Brand, Failed } from "@/components/chrome";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6"><Brand href="/" className="mb-5 text-3xl" /><Failed retry={retry} /></main>;
}
