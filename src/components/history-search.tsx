"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { HISTORY_TYPES, type HistoryType } from "@/lib/history";

/** Keeps the search in the address, so opening an entry and going back returns to the same list. */
export function HistorySearch({ base, q, type, children }: { base: string; q: string; type: HistoryType; children: React.ReactNode }) {
  const router = useRouter();
  const [loading, start] = useTransition();
  const [typed, setTyped] = useState(q);
  const [kind, setKind] = useState(type);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function show(text: string, picked: HistoryType, wait = 0) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const params = new URLSearchParams();
      if (text.trim()) params.set("q", text.trim());
      if (picked !== "all") params.set("type", picked);
      start(() => router.replace(params.size ? `${base}?${params}` : base, { scroll: false }));
    }, wait);
  }

  return (
    <>
      <form role="search" className="mt-4 grid gap-3 min-[360px]:grid-cols-[3fr_2fr]" onSubmit={(e) => { e.preventDefault(); show(typed, kind); }}>
        <input type="search" className="input" aria-label="Search the history" placeholder="Search" maxLength={100} autoComplete="off" enterKeyHint="search" value={typed}
          onChange={(e) => { setTyped(e.target.value); show(e.target.value, kind, 300); }} />
        <select className="input" aria-label="Show" value={kind} onChange={(e) => { const k = e.target.value as HistoryType; setKind(k); show(typed, k); }}>
          {HISTORY_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </form>
      <div className={`transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>{children}</div>
    </>
  );
}
