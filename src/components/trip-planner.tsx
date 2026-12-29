"use client";
import { useState } from "react";
import { parseEntry } from "@/lib/entry";
import { tripCost, type TripCar } from "@/lib/trip";
import { distanceWord, efficiencyLabel, formatEfficiency, formatMoney, formatVolume, fromMilli, toMetres, toMilli, toMillilitres, volumeShort, type Prefs } from "@/lib/units";
import { Car } from "./car";
import { BackLink } from "./chrome";
import { Figure } from "./figure";
import { Check, Field } from "./ui";

type Choice = TripCar & { id: string; name: string; body: string; paint: string };

/** What one drive costs in each car, worked out as you type. Nothing is saved. */
export function TripPlanner({ cars, prefs }: { cars: Choice[]; prefs: Prefs }) {
  const [v, setV] = useState({ distance: "100", price: "", people: "1", back: false });
  const text = (k: "distance" | "price" | "people") => ({ value: v[k], autoComplete: "off", onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  const vol = volumeShort(prefs.volumeUnit);
  const typed = parseEntry(v.distance, "thousands");
  const distance = typed ? toMetres(typed, prefs.distanceUnit) * (v.back ? 2 : 1) : 0;
  const people = /^[1-9]\d?$/.test(v.people.trim()) ? Number(v.people) : 1;
  const asked = parseEntry(v.price, "decimal");
  const price = asked ? toMilli(asked) / toMillilitres(1, prefs.volumeUnit) : undefined;
  const perVolume = (p: number) => `${new Intl.NumberFormat("en-US", { style: "currency", currency: prefs.currency, maximumFractionDigits: 3 }).format(fromMilli(p * toMillilitres(1, prefs.volumeUnit)))}/${vol}`;

  const list = cars
    .map((c) => ({ c, trip: distance > 0 ? tripCost(c, distance, price) : null }))
    .sort((a, b) => (a.trip?.fuel ?? Infinity) - (b.trip?.fuel ?? Infinity) || 0);
  const priced = list.filter((x) => x.trip);
  const spread = priced.length > 1 ? priced.at(-1)!.trip!.fuel - priced[0].trip!.fuel : 0;

  return (
    <>
      <BackLink href="/garage">Garage</BackLink>
      <h1 className="mt-1 mb-5">Trip cost</h1>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <section className="panel space-y-5 p-5 sm:p-7" aria-label="The trip">
          <Field label="Distance" suffix={prefs.distanceUnit} inputMode="decimal" {...text("distance")} className="input input-big" />
          <Check label="There and back" checked={v.back} onChange={(e) => setV({ ...v, back: e.target.checked })} />
          <div className="grid grid-cols-2 items-end gap-4">
            <Field label={`Price/${vol}`} inputMode="decimal" placeholder="Last paid" {...text("price")} />
            <Field label="People sharing" inputMode="numeric" {...text("people")} />
          </div>
          <p className="text-sm text-muted">Based on each car’s average {efficiencyLabel(prefs)} and the price at its last fill-up, unless you enter another.</p>
        </section>

        <div className="space-y-4">
          <p className="px-1 font-semibold" role="status">
            {!distance ? "Enter a distance to see what it costs." : spread >= 10 ? `${priced[0].c.name} costs ${formatMoney(spread, prefs)} less in fuel than ${priced.at(-1)!.c.name}.` : ""}
          </p>
          <ul className="space-y-4">
            {list.map(({ c, trip }) => (
              <li key={c.id} data-paint={c.paint} data-testid="trip" className="painted grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-end gap-x-4 rounded-[28px] p-5 sm:p-7">
                <h2 className="self-start text-xl break-words">{c.name}</h2>
                <Car body={c.body} paint={c.paint} className="ml-auto w-full max-w-44" />
                {trip ? (
                  <div className="col-span-2 mt-3">
                    <Figure className="[--max:3.75rem]">{formatMoney(trip.fuel, prefs)}</Figure>
                    <p className="mt-2 font-semibold">in fuel{people > 1 && `, ${formatMoney(trip.fuel / people, prefs)} each`}</p>
                    <p className="mt-1">{formatVolume(Math.round(trip.volume / 100) * 100, prefs)} at {perVolume(trip.price)}, {formatEfficiency(1 / c.use!, 1, prefs)}</p>
                    {trip.all && <p className="mt-4 border-t pt-3.5" style={{ borderColor: "color-mix(in srgb, var(--on-paint) 25%, transparent)" }}><strong>{formatMoney(trip.all, prefs)}</strong> with this car’s other costs per {distanceWord(prefs.distanceUnit)}, like service and insurance</p>}
                  </div>
                ) : distance > 0 && <p className="col-span-2 mt-3 font-semibold">{c.use ? "Enter a price to see the cost." : "Needs two full tanks logged before it can be worked out."}</p>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
