"use client";
import { useState } from "react";
import { parseEntry } from "@/lib/entry";
import { fuelFrom, yearsAhead } from "@/lib/replace";
import { costPerDistance, distanceWord, efficiencyLabel, formatMoney, formatUnitPrice, toMetres, toMilli, toMillilitres, volumeShort, type Prefs } from "@/lib/units";
import { Figure } from "./figure";
import { ErrorNote, Field } from "./ui";

type Key = "distance" | "years" | "price" | "keepWorth" | "keepLater" | "keepUse" | "keepOther" | "newWorth" | "newLater" | "newUse" | "newOther";
export type ReplaceStart = Record<"distance" | "price" | "use" | "other", string>;

/** Keeping this car against buying another, worked out as you type. Nothing is saved. */
export function ReplacePlanner({ car, start, prefs }: { car: { name: string; paint: string }; start: ReplaceStart; prefs: Prefs }) {
  const [v, setV] = useState<Record<Key, string>>({
    distance: start.distance, years: "5", price: start.price,
    keepWorth: "", keepLater: "", keepUse: start.use, keepOther: start.other, newWorth: "", newLater: "", newUse: "", newOther: start.other,
  });
  const field = (k: Key) => ({ value: v[k], autoComplete: "off", inputMode: "decimal" as const, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  const n = (k: Key) => parseEntry(v[k], k === "price" || k === "keepUse" || k === "newUse" ? "decimal" : "thousands");
  const money = (k: Key) => { const x = n(k); return x === null ? null : toMilli(x); };
  const vol = volumeShort(prefs.volumeUnit);
  const word = distanceWord(prefs.distanceUnit);
  const label = efficiencyLabel(prefs);

  const [distance, years, price] = [n("distance"), n("years"), n("price")];
  const side = (worth: Key, later: Key, use: Key, other: Key) => {
    const [a, b, u, o] = [money(worth), money(later), n(use), money(other)];
    return a === null || b === null || !u || o === null ? null : { worthNow: a, worthLater: b, use: fuelFrom(u, prefs), other: o };
  };
  const [keep, buy] = [side("keepWorth", "keepLater", "keepUse", "keepOther"), side("newWorth", "newLater", "newUse", "newOther")];
  const shared = distance && price && years && years <= 30 ? { yearly: toMetres(distance, prefs.distanceUnit), price: toMilli(price) / toMillilitres(1, prefs.volumeUnit) } : null;
  const work = (o: typeof keep) => (o && shared ? yearsAhead(o, shared.price, shared.yearly, years!) : null);
  const [kept, bought] = [work(keep), work(buy)];
  const gap = kept && bought ? bought.total - kept.total : null;
  const span = years === 1 ? "a year" : `${v.years.trim()} years`;
  // Guesses about the future don't settle a difference this small.
  const close = gap !== null && Math.abs(gap) < 0.05 * Math.max(Math.abs(kept!.total), Math.abs(bought!.total));

  const cost = (r: NonNullable<typeof kept>) => (
    <>
      <Figure className="[--max:3.5rem]">{formatUnitPrice(costPerDistance(r.total / (shared!.yearly * years!), prefs.distanceUnit), prefs)}</Figure>
      <p className="mt-2 font-semibold">per {word}, {formatMoney(r.total, prefs, { whole: true })} over {span}</p>
      <dl className="mt-4 space-y-1 border-t pt-3.5" style={{ borderColor: "color-mix(in srgb, currentColor 25%, transparent)" }}>
        {([[r.value < 0 ? "Gains value" : "Loses value", Math.abs(r.value)], ["Fuel", r.fuel], ["Other costs", r.other]] as const).map(([k, x]) => (
          <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd className="num font-bold">{formatMoney(x, prefs, { whole: true })}</dd></div>
        ))}
      </dl>
    </>
  );

  return (
    <div className="mt-4 space-y-4 sm:mt-5 sm:space-y-5">
      <section className="panel p-5 sm:p-7">
        <h2>The years ahead</h2>
        <p className="mt-1 mb-4 text-muted">Filled in from this car’s history where there’s enough of it. Change anything that will be different.</p>
        <div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-3">
          <Field label="Driven a year" suffix={prefs.distanceUnit} {...field("distance")} />
          <Field label="Years" {...field("years")} />
          <Field label={`Fuel price/${vol}`} {...field("price")} />
        </div>
        {years !== null && years > 30 && <ErrorNote>Use 30 years or fewer.</ErrorNote>}
      </section>

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
        {([
          { title: `Keep ${car.name}`, worth: "keepWorth", later: "keepLater", use: "keepUse", other: "keepOther", first: "Worth today", hint: "What you could sell it for." },
          { title: "Buy the other one", worth: "newWorth", later: "newLater", use: "newUse", other: "newOther", first: "Price", hint: "With tax and fees." },
        ] as const).map((s) => (
          <fieldset key={s.title} className="panel min-w-0 p-5 sm:p-7">
            <legend className="float-left mb-4 w-full text-[1.1875rem] leading-tight font-bold break-words">{s.title}</legend>
            <div className="clear-both space-y-4">
              <Field label={s.first} suffix={prefs.currency} hint={s.hint} {...field(s.worth)} />
              <Field label={`Worth after ${years ? span : "that"}`} suffix={prefs.currency} hint="Prices for similar cars that much older are a good guide." {...field(s.later)} />
              <Field label={label} {...field(s.use)} />
              <Field label="Other costs a year" suffix={prefs.currency} hint={s.worth === "keepWorth" ? "Insurance, service, tires and the rest." : "Starts the same as the car you have. Check the insurance."} {...field(s.other)} />
            </div>
          </fieldset>
        ))}
      </div>

      <p className="panel p-5 text-xl font-bold text-balance sm:p-7" role="status">
        {gap === null ? "Fill in the boxes above to compare them."
          : close ? "They cost about the same. Pick the one you’d rather drive."
          : gap > 0 ? `Keeping ${car.name} costs ${formatMoney(gap, prefs, { whole: true })} less over ${span}.`
          : `The other one costs ${formatMoney(-gap, prefs, { whole: true })} less over ${span}.`}
      </p>
      {(kept || bought) && (
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
          {kept && <section data-paint={car.paint} data-testid="keep" className="painted rounded-[28px] p-5 sm:p-7 [box-shadow:inset_0_0_0_1.5px_color-mix(in_srgb,var(--on-paint)_30%,transparent)]"><h2 className="mb-5 break-words">Keep {car.name}</h2>{cost(kept)}</section>}
          {bought && <section data-testid="buy" className="inked rounded-[28px] p-5 sm:p-7"><h2 className="mb-5">Buy the other one</h2>{cost(bought)}</section>}
        </div>
      )}
      <p className="panel p-5 text-sm text-muted sm:px-7">Loan interest isn’t included. If you’d borrow for one of them, add the yearly interest to its other costs.</p>
    </div>
  );
}
