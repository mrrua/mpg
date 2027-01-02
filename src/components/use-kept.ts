import { useEffect, useRef } from "react";

const KEY = "mpg-kept";
const HOUR = 3_600_000;
/* Only ever set in the browser, by the form that's open. */
let current: (() => unknown) | null = null;
let reloading = false;

const here = () => window.location.pathname + window.location.search;
export const isReloading = () => reloading;
export const isKept = () => current !== null;

/** Reloads the page and brings what was typed along. */
export function reloadKept() {
  try {
    if (current) sessionStorage.setItem(KEY, JSON.stringify({ path: here(), at: Date.now(), value: current() }));
    reloading = true;
  } catch {
    // Without storage, leaving still asks first.
  }
  window.location.reload();
}

/** Keeps a form through a reload after mpg was updated. */
export function useKept<T>(value: T, restore: (value: T) => void) {
  const now = useRef(value);
  useEffect(() => { now.current = value; });
  useEffect(() => {
    const read = () => now.current;
    current = read;
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { path: string; at: number; value: T } | null;
      sessionStorage.removeItem(KEY);
      if (kept && kept.path === here() && Date.now() - kept.at < HOUR) restore(kept.value);
    } catch {
      // The form just opens as it normally would.
    }
    return () => { if (current === read) current = null; };
    // Once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
