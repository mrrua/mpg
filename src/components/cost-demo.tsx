"use client";
import Link from "next/link";
import { useState } from "react";
import { BODIES, BODY_LABEL, PAINT_LABEL, type Body, type Paint } from "@/lib/looks";
import { formatUnitPrice } from "@/lib/units";
import { Car } from "./car";
import { Brand } from "./chrome";
import { Icon } from "./icons";

const MILES = 12_000;
const COSTS = [
  { name: "Fuel", dollars: 1440, slot: 1 },
  { name: "Insurance", dollars: 1380, slot: 5 },
  { name: "Maintenance", dollars: 312, slot: 2 },
  { name: "Tires", dollars: 180, slot: 4 },
  { name: "Registration", dollars: 120, slot: 6 },
];
const PAINTS: Paint[] = ["yellow", "red", "blue", "teal", "pink", "green", "white", "black"];
const cents = (dollars: number) => formatUnitPrice(dollars / MILES, { currency: "USD" });

/** The app's main idea in miniature: it takes the look of your car, and you pick what counts. */
export function Hero() {
  const [body, setBody] = useState<Body>("wagon");
  const [paint, setPaint] = useState<Paint>("yellow");
  const [on, setOn] = useState(() => new Set(COSTS.map((c) => c.name)));
  const total = COSTS.reduce((n, c) => n + (on.has(c.name) ? c.dollars : 0), 0);
  const toggle = (name: string) => {
    const next = new Set(on);
    if (!next.delete(name)) next.add(name);
    setOn(next);
  };
  return (
    <div data-paint={paint} className="painted transition-colors duration-300">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand className="text-3xl" />
        <Link className="btn btn-ghost" href="/login">Log in</Link>
      </header>
      <section className="mx-auto max-w-6xl px-4 pt-6 pb-10 sm:px-6 md:pt-12 md:pb-14">
        <h1 className="max-w-4xl text-[clamp(2.75rem,8.500vw,6rem)] leading-[0.95]">Know what each mile costs</h1>
        <div className="mt-6 grid items-end gap-x-10 gap-y-8 md:grid-cols-[4fr_6fr]">
          <div>
            <p className="text-xl">Log your fill-ups, service and other car costs. mpg turns them into fuel economy and a real cost per mile for every car you own.</p>
            <Link className="btn btn-paint mt-7 min-h-14 px-7 text-lg" href="/signup">Create an account</Link>
          </div>
          <Car body={body} paint={paint} road className="w-full" />
        </div>

        <div className="mt-8 grid gap-7 rounded-[28px] bg-surface p-5 text-ink sm:p-8 md:grid-cols-[4fr_6fr] md:gap-10">
          <div className="flex flex-col justify-between gap-6">
            <div>
              <p className="figure text-7xl sm:text-8xl" role="status">{cents(total)}</p>
              <p className="mt-3 text-lg font-semibold">per mile</p>
              <p className="num text-muted">An example year: ${total.toLocaleString("en-US")} over {MILES.toLocaleString("en-US")} miles</p>
            </div>
            <div className="space-y-4">
              <label className="block"><span className="label">Your car</span>
                <select className="input" value={body} onChange={(e) => setBody(e.target.value as Body)}>{BODIES.map((b) => <option key={b} value={b}>{BODY_LABEL[b]}</option>)}</select>
              </label>
              <fieldset>
                <legend className="sr-only">Paint</legend>
                <div className="grid grid-cols-8 gap-2">
                  {PAINTS.map((p) => (
                    <label key={p} data-paint={p} title={PAINT_LABEL[p]} className="painted relative grid h-10 cursor-pointer place-items-center rounded-[11px] has-checked:outline-3 has-checked:outline-offset-2 has-checked:outline-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)">
                      <input type="radio" name="paint" className="tile-input" checked={paint === p} onChange={() => setPaint(p)} /><span className="sr-only">{PAINT_LABEL[p]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
          <fieldset className="min-w-0">
            <legend className="mb-3 text-lg font-bold">Choose what counts</legend>
            <div className="flex h-12 gap-0.5 overflow-hidden rounded-xl bg-sunken" aria-hidden>
              {COSTS.map((c) => <span key={c.name} className="transition-[width] duration-300" style={{ width: on.has(c.name) ? `${(c.dollars / total) * 100}%` : 0, background: `var(--s${c.slot})` }} />)}
            </div>
            <div className="mt-3 divide-y divide-line">
              {COSTS.map((c) => (
                <label key={c.name} className="relative flex min-h-13 cursor-pointer items-center gap-3 has-focus-visible:outline-3 has-focus-visible:outline-(--focus)">
                  <input type="checkbox" className="peer tile-input" checked={on.has(c.name)} onChange={() => toggle(c.name)} />
                  <span className="grid size-6 flex-none place-items-center rounded-lg text-transparent shadow-[inset_0_0_0_2px_var(--field)] peer-checked:text-[#14161a] peer-checked:shadow-none" style={on.has(c.name) ? { background: `var(--s${c.slot})` } : undefined}><Icon name="check" className="size-4" /></span>
                  <span className="flex-1 font-semibold">{c.name}</span>
                  <span className="num text-muted">${c.dollars.toLocaleString("en-US")}</span>
                  <span className="num w-14 text-right font-bold">{on.has(c.name) ? cents(c.dollars) : "–"}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>
    </div>
  );
}
