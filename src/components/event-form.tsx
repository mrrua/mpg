"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveEvent, type EventInput } from "@/lib/actions";
import { parseEntry } from "@/lib/entry";
import { useToday } from "./use-today";
import { Check, ErrorNote, Field, Select, Submit, useSave } from "./ui";

type Fuel = "volume" | "price" | "total";
type Props = {
  vehicleId: string;
  eventId: string | null;
  initial: Omit<EventInput, "confirmed">;
  lastOdometer: string;
  units: { distance: string; volume: string; currency: string; decimals: number };
  categories: { id: string; name: string }[];
};

export function EventForm({ vehicleId, eventId, initial, lastOdometer, units, categories }: Props) {
  const [v, setV] = useState(initial);
  const isFuel = v.type === "fuel";
  const { pending, problem, save, clear } = useSave();
  const router = useRouter();
  const back = `/vehicles/${vehicleId}`;
  useToday(!initial.date, (d) => setV((o) => (o.date ? o : { ...o, date: d })));

  const set = (patch: Partial<typeof v>) => {
    setV({ ...v, ...patch });
    if (problem?.warning) clear();
  };
  const text = (k: "date" | "odometer" | "vendor") => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: e.target.value }) });

  // The two fuel numbers touched last are kept; the third is worked out from them.
  const [price, setPrice] = useState(() => solve({ volume: initial.volume, total: initial.items[0]?.cost ?? "", price: "" }, "price"));
  const [touched, setTouched] = useState<Fuel[]>(["total", "volume"]);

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
  const fuel = (k: Fuel, value: string) => ({ value, inputMode: "decimal" as const, onChange: (e: React.ChangeEvent<HTMLInputElement>) => changeFuel(k, e.target.value) });

  const setItem = (i: number, patch: Partial<(typeof v.items)[number]>) => set({ items: v.items.map((it, n) => (n === i ? { ...it, ...patch } : it)) });
  const sum = v.items.reduce((n, i) => n + (parseEntry(i.cost, "thousands") ?? 0), 0);

  async function submit(confirmed: boolean) {
    if (await save(() => saveEvent(vehicleId, eventId, { ...v, confirmed }))) router.push(back);
  }

  return (
    <form className="mt-6 max-w-lg space-y-5" onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <div className="grid gap-4 min-[360px]:grid-cols-2">
        <Field label="Date" type="date" required {...text("date")} />
        <Field label="Odometer" suffix={isFuel ? units.distance : `${units.distance}, optional`} inputMode="decimal" required={isFuel} autoFocus={!eventId}
          hint={lastOdometer ? `Last: ${lastOdometer}` : undefined} {...text("odometer")} />
      </div>

      {isFuel ? (
        <>
          <fieldset>
            <legend className="mb-2 text-sm text-muted">Fill in any two and the third is worked out.</legend>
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
          <Field label="Station" suffix="optional" maxLength={120} {...text("vendor")} />
        </>
      ) : (
        <>
          <Field label={v.type === "service" ? "Shop" : "Paid to"} suffix="optional" maxLength={120} {...text("vendor")} />
          <fieldset className="space-y-4">
            <legend className="mb-2 text-lg font-bold">{v.type === "service" ? "What was done" : "What it was for"}</legend>
            {v.items.map((it, i) => (
              <div key={i} className="panel space-y-3 p-4">
                <Field label="Description" placeholder={v.type === "service" ? "Oil and filter change" : "Six-month policy"} maxLength={200}
                  value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />
                <div className="grid gap-3 min-[360px]:grid-cols-2">
                  <Select label="Category" value={it.categoryId} onChange={(e) => setItem(i, { categoryId: e.target.value })}>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <Field label="Cost" suffix={units.currency} inputMode="decimal" required value={it.cost} onChange={(e) => setItem(i, { cost: e.target.value })} />
                </div>
                {v.items.length > 1 && <button type="button" className="link link-tap" aria-label={`Remove line ${i + 1}`} onClick={() => set({ items: v.items.filter((_, n) => n !== i) })}>Remove this line</button>}
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className="btn" onClick={() => set({ items: [...v.items, { categoryId: v.items.at(-1)!.categoryId, description: "", cost: "" }] })}>Add another line</button>
              {v.items.length > 1 && <p className="num font-semibold">Total {sum.toFixed(units.decimals)} {units.currency}</p>}
            </div>
          </fieldset>
        </>
      )}

      <div>
        <label className="label" htmlFor="notes">Notes <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="notes" className="input" rows={3} maxLength={2000} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
      </div>

      {problem?.warning
        ? (
          <div className="note-warn space-y-3" role="alert">
            <p>{problem.error}</p>
            <button type="button" className="btn" disabled={pending} onClick={() => submit(true)}>It’s right, save it</button>
          </div>
        )
        : <ErrorNote>{problem?.error}</ErrorNote>}
      <div className="flex gap-3">
        <Submit className="btn btn-main flex-1 sm:flex-none" pending={pending} busy="Saving">{eventId ? "Save changes" : isFuel ? "Save fill-up" : v.type === "service" ? "Save service" : "Save cost"}</Submit>
        <Link className="btn" href={back}>Cancel</Link>
      </div>
    </form>
  );
}
