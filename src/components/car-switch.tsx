"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Car } from "./car";
import { LinkHint } from "./chrome";

type Choice = { id: string; name: string; body: string; paint: string };

/** The other cars this entry could be for. With a long row, the chosen one is brought into view. */
export function CarSwitch({ cars, current, type }: { cars: Choice[]; current: string; type: string }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (on) row.current!.scrollLeft = on.offsetLeft - (row.current!.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  return (
    <nav ref={row} data-keep aria-label="Vehicle" className="relative -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {cars.map((c) => (
        <Link key={c.id} href={`/vehicles/${c.id}/events/new?type=${type}`} replace aria-current={c.id === current ? "true" : undefined}
          className="glass relative flex min-h-12 max-w-56 flex-none items-center gap-2.5 rounded-2xl py-1.5 pr-4 pl-2 font-semibold shadow-none focus-visible:-outline-offset-2 aria-[current]:[--clear:100%] aria-[current]:outline-2 aria-[current]:-outline-offset-2 aria-[current]:outline-ink">
          <span data-paint={c.paint} className="painted grid h-9 w-14 flex-none place-items-center rounded-[10px] px-1"><Car body={c.body} paint={c.paint} className="w-full" /></span>
          <span className="truncate">{c.name}</span>
          <LinkHint />
        </Link>
      ))}
    </nav>
  );
}
