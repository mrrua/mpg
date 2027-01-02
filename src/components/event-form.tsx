"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveEvent, type EventInput } from "@/lib/actions";
import { carry, dropDraft, heldDraft, holdDraft, settleDraft, switchDraft, type Draft, type FuelBox as Fuel } from "@/lib/draft";
import { parseEntry } from "@/lib/entry";
import { mentions } from "@/lib/reminders";
import type { OpenTank } from "@/lib/metrics";
import type { Suggestions } from "@/lib/suggest";
import { distanceWord, efficiencyLabel, efficiencyValue, fromMetres, formatUnitPrice, toMetres, toMilli, toMillilitres, type Prefs } from "@/lib/units";
import { announce } from "./saved-note";
import { useToday } from "./use-today";
import { useKept } from "./use-kept";
import { useUnsaved } from "./use-unsaved";
import { Check, Field, Problem, Select, Submit, useSave } from "./ui";

type Props = {
  vehicleId: string;
  eventId: string | null;
  initial: Omit<EventInput, "confirmed">;
  lastOdometer: string;
  units: { distance: string; volume: string; currency: string; decimals: number };
  categories: { id: string; name: string; credit: boolean }[];
  /** This car's reminders, to tick off. */
  reminders: { id: string; name: string }[];
  /** What this fill-up is measured from. Null when there's no full tank before it, or it's an old entry. */
  tank: OpenTank | null;
  prefs: Prefs;
  suggestions: Suggestions;
};

export function EventForm({ vehicleId, eventId, initial, lastOdometer, units, categories, reminders, tank, prefs, suggestions }: Props) {
  // Coming from another car or type of entry, what was typed there comes along.
  const [start] = useState(() => {
    const held = eventId ? null : heldDraft();
    return { carried: !!held, draft: held ? carry(held, initial, categories) : null };
  });
  const [v, setV] = useState(start.draft?.v ?? initial);
  const isFuel = v.type === "fuel";
  const { pending, problem, save, clear } = useSave();
  const router = useRouter();
  const back = `/vehicles/${vehicleId}`;
  useToday(!v.date, (d) => setV((o) => (o.date ? o : { ...o, date: d })));

  const { touch, leave } = useUnsaved({ carried: start.carried, onKeep: switchDraft });

  const set = (patch: Partial<typeof v>) => {
    touch();
    setV({ ...v, ...patch });
    if (problem?.warning) clear();
  };
  const text = (k: "date" | "odometer" | "vendor") => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: e.target.value }) });

  // The two fuel numbers touched last are kept; the third is worked out from them.
  const [price, setPrice] = useState(() => start.draft?.price ?? solve({ volume: initial.volume, total: initial.items[0]?.cost ?? "", price: "" }, "price"));
  const [touched, setTouched] = useState<Fuel[]>(start.draft?.touched ?? ["total", "volume"]);
  const parked = start.draft?.parked ?? null;
  useEffect(() => { if (!eventId) holdDraft({ v, price, touched, parked } satisfies Draft); }, [eventId, v, price, touched, parked]);
  useKept({ v, price, touched }, (kept) => { setV({ ...initial, ...kept.v }); setPrice(kept.price); setTouched(kept.touched); touch(); });
  useEffect(() => { settleDraft(); return dropDraft; }, []);

  function solve(n: Record<Fuel, string>, unknown: Fuel): string {
    const volume = parseEntry(n.volume, "decimal");
    const price = parseEntry(n.price, "decimal");
    const total = parseEntry(n.total, "thousands");
    if (unknown === "total") return volume && price ? (volume * price).toFixed(units.decimals) : "";
    if (unknown === "price") return volume && total ? (total / volume).toFixed(3) : "";
    return price && total ? (total / price).toFixed(3) : "";
  }
  function changeFuel(k: Fuel, value: string) {
    const kept = [k, ...touched.filter((t) => t !== k)].slice(0, 2);
    const unknown = (["volume", "price", "total"] as const).find((t) => !kept.includes(t))!;
    const n: Record<Fuel, string> = { volume: v.volume, price, total: v.items[0].cost, [k]: value };
    // Leave the third number alone until there are two to work it out from.
    const solved = solve(n, unknown);
    if (solved) n[unknown] = solved;
    // An empty box isn't a choice, so filling another one next still works.
    setTouched(kept);
    setPrice(n.price);
    set({ volume: n.volume, items: [{ ...v.items[0], cost: n.total }] });
  }
  const fuel = (k: Fuel, value: string) => ({ value, className: "input input-big", autoComplete: "off", inputMode: "decimal" as const, onChange: (e: React.ChangeEvent<HTMLInputElement>) => changeFuel(k, e.target.value) });

  const setItem = (i: number, patch: Partial<(typeof v.items)[number]>) => set({ items: v.items.map((it, n) => (n === i ? { ...it, ...patch } : it)) });
  const credit = new Set(categories.filter((c) => c.credit).map((c) => c.id));
  const sum = v.items.reduce((n, i) => n + (parseEntry(i.cost, "thousands") ?? 0) * (i.back || credit.has(i.categoryId) ? -1 : 1), 0);

  // Ticked when the description names it, until the person says otherwise.
  const ticked = (r: { id: string; name: string }) => v.reminders[r.id] ?? v.items.some((i) => mentions(i.description, r.name));

  async function submit(confirmed: boolean) {
    if (!(await save(() => saveEvent(vehicleId, eventId, { ...v, reminders: isFuel ? {} : Object.fromEntries(reminders.map((r) => [r.id, ticked(r)])), confirmed })))) return;
    announce(eventId ? "Changes saved" : isFuel ? `Fill-up saved${live?.economy ? `: ${live.economy} ${efficiencyLabel(prefs)}` : ""}` : v.type === "service" ? "Service saved" : "Cost saved");
    leave(() => router.push(back));
  }

  // What the numbers typed so far say about this tank, before anything is saved.
  const live = (() => {
    if (!isFuel || !tank || !v.fullTank || v.missedPrevious || (v.date && v.date < tank.date)) return null;
    const odometer = parseEntry(v.odometer, "thousands");
    const distance = odometer === null ? 0 : toMetres(odometer, prefs.distanceUnit) - tank.odometer;
    if (distance <= 0) return null;
    const volume = parseEntry(v.volume, "decimal");
    const total = parseEntry(v.items[0].cost, "thousands");
    return {
      distance: Math.round(fromMetres(distance, prefs.distanceUnit)).toLocaleString("en-US"),
      economy: volume ? efficiencyValue(distance, toMillilitres(volume, prefs.volumeUnit) + tank.volume, prefs).toFixed(1) : null,
      cost: total ? formatUnitPrice((toMilli(total) + tank.cost) / 1000 / fromMetres(distance, prefs.distanceUnit), prefs) : null,
    };
  })();

  return (
    <form className={`mt-4 ${isFuel && !eventId ? "lg:grid lg:grid-cols-[3fr_2fr] lg:items-start lg:gap-x-5" : "lg:max-w-3xl"}`} onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <div className="panel space-y-5 p-5 sm:p-7">
      <div className={`grid items-start gap-4 ${isFuel ? "min-[360px]:grid-cols-[2fr_3fr]" : "min-[360px]:grid-cols-2"}`}>
        <Field label="Date" type="date" required className={isFuel ? "input min-h-16" : "input"} {...text("date")} />
        <Field label="Odometer" suffix={units.distance} inputMode="decimal" required={isFuel} autoFocus={!eventId} autoComplete="off" className={isFuel ? "input input-big" : "input"}
          hint={[!isFuel && "Optional.", lastOdometer && `Last: ${lastOdometer.replace(" ", "\u00a0")}`].filter(Boolean).join(" ") || undefined} {...text("odometer")} />
      </div>

      {isFuel ? (
        <>
          <fieldset>
            <legend className="mb-3 text-muted">Fill in any two and the third is worked out.{suggestions.lastPrice && ` Last time it was ${suggestions.lastPrice}.`}</legend>
            <div className="grid grid-cols-3 items-end gap-3">
              <Field label="Amount" suffix={units.volume} required {...fuel("volume", v.volume)} />
              <Field label={`Price/${units.volume}`} {...fuel("price", price)} />
              <Field label="Total" suffix={units.currency} required {...fuel("total", v.items[0].cost)} />
            </div>
          </fieldset>
          <div>
            <Check label="Filled the tank" checked={v.fullTank} onChange={(e) => set({ fullTank: e.target.checked })} />
            <Check label="I missed logging a fill-up before this one" checked={v.missedPrevious} onChange={(e) => set({ missedPrevious: e.target.checked })} />
          </div>
        </>
      ) : (
        <>
          <Field label={v.type === "service" ? "Shop" : "Paid to"} suffix="optional" maxLength={120} options={suggestions.vendors} {...text("vendor")} />
          <fieldset className="space-y-4">
            <legend className="mb-3 text-lg font-bold">{v.type === "service" ? "What was done" : "What it was for"}</legend>
            {v.items.map((it, i) => (
              <div key={i} className="space-y-3 not-first-of-type:border-t not-first-of-type:border-line not-first-of-type:pt-5">
                <Field label="Description" placeholder={v.type === "service" ? "Oil and filter change" : "Six-month policy"} maxLength={200} options={suggestions.descriptions}
                  value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />
                <div className="grid gap-3 min-[360px]:grid-cols-[3fr_2fr]">
                  <Select label="Category" value={it.categoryId} onChange={(e) => setItem(i, { categoryId: e.target.value })}>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <Field label="Cost" suffix={units.currency} inputMode="decimal" required value={it.cost} onChange={(e) => setItem(i, { cost: e.target.value })} />
                </div>
                {!credit.has(it.categoryId) && <Check label="This is money back, like a refund or discount" checked={it.back} onChange={(e) => setItem(i, { back: e.target.checked })} />}
                {v.items.length > 1 && <button type="button" className="link link-tap" aria-label={`Remove line ${i + 1}`} onClick={() => set({ items: v.items.filter((_, n) => n !== i) })}>Remove this line</button>}
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className="btn" onClick={() => set({ items: [...v.items, { categoryId: v.items.at(-1)!.categoryId, description: "", cost: "", back: false }] })}>Add another line</button>
              {v.items.length > 1 && <p className="num font-semibold">Total {sum.toFixed(units.decimals)} {units.currency}</p>}
            </div>
          </fieldset>
          {reminders.length > 0 && (
            <fieldset>
              <legend className="text-lg font-bold">This also takes care of</legend>
              <p className="text-muted">Ticked reminders start over from this date.</p>
              {reminders.map((r) => <Check key={r.id} label={r.name} checked={ticked(r)} onChange={(e) => set({ reminders: { ...v.reminders, [r.id]: e.target.checked } })} />)}
            </fieldset>
          )}
        </>
      )}
      </div>

      {isFuel && !eventId && (
        <aside className="inked glass-dark mt-4 rounded-[20px] p-5 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:mt-0 lg:p-7" aria-live="polite">
          <h2>This tank</h2>
          {live ? (
            <dl className="mt-4 flex flex-wrap items-end gap-x-7 gap-y-4 lg:block lg:space-y-6">
              <div><dd className="figure text-6xl lg:text-7xl">{live.economy ?? "–"}</dd><dt className="mt-2 text-muted">{efficiencyLabel(prefs)}</dt></div>
              <div><dd className="figure text-3xl">{live.cost ?? "–"}</dd><dt className="mt-1.5 text-muted">fuel per {distanceWord(prefs.distanceUnit)}</dt></div>
              <div><dd className="figure text-3xl">{live.distance}</dd><dt className="mt-1.5 text-muted">{prefs.distanceUnit} driven</dt></div>
            </dl>
          ) : (
            <p className="mt-2 text-muted">
              {!tank ? "Fuel economy starts with your next full tank after this one."
                : !v.fullTank ? "Partial fills are added to your next full tank."
                : v.missedPrevious ? "Fuel economy picks up again at your next full tank."
                : "Enter the odometer and fuel to see how this tank did."}
            </p>
          )}
        </aside>
      )}

      <div className="panel mt-4 space-y-5 p-5 sm:p-7">
        {isFuel && (
          <div>
            <Field label="Station" suffix="optional" maxLength={120} options={suggestions.vendors} {...text("vendor")} />
            {suggestions.chips.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Used lately">
                {suggestions.chips.map((name) => <button key={name} type="button" className="btn min-h-11 max-w-full px-3.5 text-sm" aria-pressed={v.vendor === name} onClick={() => set({ vendor: v.vendor === name ? "" : name })}><span className="truncate">{name}</span></button>)}
              </div>
            )}
          </div>
        )}
        <div>
          <label className="label" htmlFor="notes">Notes <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="notes" className="input" rows={3} maxLength={2000} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      </div>

      <Problem problem={problem} pending={pending} onConfirm={() => submit(true)} />
      {/* Directly in the form: it can only stay in view as far as its parent reaches. */}
      <div className="glass save-bar mt-4">
        <Submit className="btn btn-main min-h-14 flex-1 text-lg" pending={pending} busy="Saving">{eventId ? "Save changes" : isFuel ? "Save fill-up" : v.type === "service" ? "Save service" : "Save cost"}</Submit>
        <Link className="btn min-h-14" href={back}>Cancel</Link>
      </div>
    </form>
  );
}
