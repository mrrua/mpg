"use client";
import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";

const HOUR = 3_600_000;

/** Renews the login while the app is in use. Only a request from the browser can renew its cookie.
 * The server does it at most once a day; this also covers an installed app that's left open for weeks. */
export function KeepLogin() {
  useEffect(() => {
    let last = 0;
    const renew = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < HOUR) return;
      last = Date.now();
      // Offline is fine. The next visit tries again.
      authClient.getSession().catch(() => {});
    };
    renew();
    document.addEventListener("visibilitychange", renew);
    return () => document.removeEventListener("visibilitychange", renew);
  }, []);
  return null;
}
