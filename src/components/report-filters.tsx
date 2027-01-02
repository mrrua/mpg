"use client";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useTransition } from "react";
import { plausibleDate } from "@/lib/entry";
import { PRESETS, type Filters } from "@/lib/filters";
import { Check, Field, Select } from "./ui";

type Option = { id: string; name: string };

export function ReportFilters({ filters, vehicles, categories, children }: { filters: Filters; vehicles: Option[]; categories: Option[]; children: React.ReactNode }) {
  const router = useRouter();
  const [loading, start] = useTransition();
  // Boxes respond at once, and quick changes build on each other while the page catches up.
  const [picked, setPicked] = useOptimistic({ v: filters.vehicles, c: filters.categories });
  const latest = useRef("");
  const bar = useRef<HTMLDivElement>(null);

  // The lists close the way any menu does: a click elsewhere, or Escape.
  useEffect(() => {
    const open = () => bar.current?.querySelector<HTMLDetailsElement>("details[open]");
    const away = (e: PointerEvent) => { const d = open(); if (d && !d.contains(e.target as Node)) d.open = false; };
    const key = (e: KeyboardEvent) => {
      const d = open();
      if (e.key !== "Escape" || !d) return;
      d.open = false;
      d.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, []);

  function apply(patch: Record<string, string | null>) {
    const q = new URLSearchParams(loading ? latest.current : window.location.search);
    for (const [k, v] of Object.entries(patch)) if (v === null) q.delete(k); else q.set(k, v);
    latest.current = q.toString();
    start(() => {
      const list = (k: "v" | "c") => (typeof patch[k] === "string" ? patch[k].split(",").filter(Boolean) : picked[k]);
      setPicked({ v: list("v"), c: list("c") });
      router.replace(`/reports?${q}`, { scroll: false });
    });
  }
  // The boxes keep what was typed, even when it was read the other way round.
  const typed = filters.swapped ? { from: filters.range.to, to: filters.range.from } : filters.range;
  // A whole date counts at once. One that's still being typed, or emptied, waits until the box is left.
  const dates = (k: "from" | "to") => ({
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => { if (plausibleDate(e.target.value)) apply({ [k]: e.target.value }); },
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => { if (e.target.value !== (typed[k] ?? "")) apply({ [k]: e.target.value || null }); },
  });
  const toggle = (key: "v" | "c", all: Option[], chosen: string[], id: string) =>
    apply({ [key]: all.map((o) => o.id).filter((o) => (o === id) !== chosen.includes(o)).join(",") });

  const picker = (label: string, key: "v" | "c", all: Option[], chosen: string[]) => (
    <details name="report-filter" className={`group sm:relative ${vehicles.length > 1 ? "" : "max-sm:col-span-2"} max-[359px]:col-span-2`}>
      <summary className="btn min-h-[3.25rem] w-full list-none justify-between px-3 sm:w-auto [&::-webkit-details-marker]:hidden">
        {label}: {chosen.length === all.length ? "all" : `${chosen.length} of ${all.length}`}
        <svg viewBox="0 0 12 12" className="size-3 flex-none transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 4l4 4 4-4" /></svg>
      </summary>
      <div className="glass rounded-[20px] [--clear:86%] absolute inset-x-0 z-10 mt-2 max-h-[min(34rem,60vh)] overflow-y-auto overscroll-contain px-4 py-3 sm:right-auto sm:max-h-[min(34rem,70vh)] sm:w-72">
        <div className="flex gap-5">
          <button type="button" className="link min-h-11" onClick={() => apply({ [key]: all.map((o) => o.id).join(",") })}>All</button>
          <button type="button" className="link min-h-11" onClick={() => apply({ [key]: "" })}>None</button>
        </div>
        {all.map((o) => <Check key={o.id} label={o.name} checked={chosen.includes(o.id)} onChange={() => toggle(key, all, chosen, o.id)} />)}
      </div>
    </details>
  );

  return (
    <>
      <div ref={bar} className="relative mb-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <div className="max-sm:col-span-2"><Select label="Dates" className="input bg-surface" value={filters.preset} onChange={(e) => apply({ range: e.target.value, from: null, to: null })}>
          {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </Select></div>
        {filters.preset === "custom" && (
          <div className="grid grid-cols-2 gap-3 max-sm:col-span-2">
            <Field label="From" type="date" defaultValue={typed.from ?? ""} {...dates("from")} />
            <Field label="To" type="date" defaultValue={typed.to ?? ""} {...dates("to")} />
          </div>
        )}
        {filters.swapped && <p className="text-muted max-sm:col-span-2 sm:order-last sm:w-full" role="status">From is later than To, so these are the dates between them.</p>}
        {picker("Costs", "c", categories, picked.c)}
        {vehicles.length > 1 && picker("Vehicles", "v", vehicles, picked.v)}
      </div>
      <div className={`transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>{children}</div>
    </>
  );
}
