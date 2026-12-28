"use client";
import { Failed } from "@/components/chrome";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <Failed retry={retry} />;
}
