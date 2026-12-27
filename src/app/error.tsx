"use client";
import { Brand, Failed } from "@/components/chrome";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="mx-auto max-w-md px-4 py-12 sm:py-20"><Brand href="/" className="mb-8" /><Failed retry={retry} /></main>;
}
