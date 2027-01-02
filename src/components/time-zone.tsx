"use client";
import { useEffect } from "react";
import { saveTimeZone } from "@/lib/actions";

/** Tells the server which time zone this device is in, so “today” is the person's own. Only when it changed. */
export function TimeZone({ known }: { known: string | null }) {
  useEffect(() => {
    const check = () => {
      const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // Offline is fine. The next visit tries again.
      if (here && here !== known && document.visibilityState === "visible") saveTimeZone(here).catch(() => {});
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [known]);
  return null;
}
