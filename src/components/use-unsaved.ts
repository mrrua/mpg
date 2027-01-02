"use client";
import { useCallback, useEffect, useRef } from "react";
import { isReloading } from "./use-kept";

const QUESTION = "Leave without saving? What you typed will be lost.";

/** Asks before something typed is lost, whether by a link, the back button or closing the tab.
 * Links inside `data-keep` take what was typed along, so they don't ask.
 * The back button can't be stopped, so once something is typed an extra step is put in the history for it to use up. */
export function useUnsaved({ carried = false, onKeep }: { carried?: boolean; onKeep?: () => void } = {}) {
  const typed = useRef(false);
  const extra = useRef(false);
  const then = useRef<(() => void) | null>(null);
  const passing = useRef(false);

  const touch = useCallback(() => {
    typed.current = true;
    if (extra.current) return;
    extra.current = true;
    window.history.pushState(null, "");
  }, []);
  /** Takes the extra step out of the history again, then goes on. */
  const unwind = useCallback((next: () => void) => {
    if (!extra.current) return next();
    extra.current = false;
    then.current = next;
    window.history.back();
  }, []);
  /** For after saving: nothing is lost any more, so nothing is asked. */
  const leave = useCallback((next: () => void) => { typed.current = false; unwind(next); }, [unwind]);

  const keep = useRef(onKeep);
  useEffect(() => { keep.current = onKeep; });
  useEffect(() => { if (carried) touch(); }, [carried, touch]);

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (passing.current || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self") || a.getAttribute("href")!.startsWith("#")) return;
      const keeps = a.closest("[data-keep]");
      if (!typed.current) return;
      if (keeps) keep.current?.();
      e.preventDefault();
      e.stopPropagation();
      if (!keeps && !window.confirm(QUESTION)) return;
      if (!keeps) typed.current = false;
      unwind(() => { passing.current = true; a.click(); passing.current = false; });
    };
    const back = () => {
      if (then.current) {
        const next = then.current;
        then.current = null;
        // After the router has dealt with this step too.
        setTimeout(next);
      } else if (extra.current) {
        extra.current = false;
        if (!window.confirm(QUESTION)) return touch();
        typed.current = false;
        window.history.back();
      }
    };
    const close = (e: BeforeUnloadEvent) => { if (typed.current && !isReloading()) e.preventDefault(); };
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", back);
    window.addEventListener("beforeunload", close);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", back);
      window.removeEventListener("beforeunload", close);
    };
  }, [touch, unwind]);
  return { touch, leave };
}
