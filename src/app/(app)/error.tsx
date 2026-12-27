"use client";
import { Failed } from "@/components/chrome";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <div className="max-w-md"><Failed retry={retry} /></div>;
}
