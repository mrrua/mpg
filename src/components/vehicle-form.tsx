"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveVehicle, type VehicleInput } from "@/lib/actions";
import { BODIES, BODY_LABEL, PAINT_LABEL, PAINTS } from "@/lib/looks";
import { Car } from "./car";
import { BackLink } from "./chrome";
import { announce } from "./saved-note";
import { useToday } from "./use-today";
import { useKept } from "./use-kept";
import { useUnsaved } from "./use-unsaved";
import { Field, Problem, Submit, useSave } from "./ui";

export function VehicleForm({ id, initial, unit }: { id: string | null; initial: VehicleInput; unit: string }) {
  const [v, setV] = useState(initial);
  const { pending, problem, save, clear } = useSave();
  const router = useRouter();
  const { touch, leave } = useUnsaved();
  useToday(!initial.startDate, (d) => setV((o) => (o.startDate ? o : { ...o, startDate: d })));
  useKept(v, (kept) => { setV({ ...initial, ...kept }); touch(); });
  const bind = (k: Exclude<keyof VehicleInput, "body" | "paint">) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  async function submit(confirmed: boolean) {
    const r = await save(() => saveVehicle(id, v, confirmed));
    if (!r) return;
    announce(id ? "Changes saved" : "Vehicle added");
    leave(() => router.push(`/vehicles/${r.id}`));
  }
  return (
    <form className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-5" onChange={() => { touch(); if (problem?.warning) clear(); }} onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <div data-paint={v.paint} className="paint-page" aria-hidden />
      <div data-paint={v.paint} className="painted glass-paint sticky top-0 z-10 -mx-4 -mt-5 px-5 pt-3 pb-3 sm:static sm:mx-0 sm:mt-0 sm:px-3 sm:pt-0 lg:sticky lg:top-24">
        <BackLink href={id ? `/vehicles/${id}` : "/garage"}>{id ? initial.name : "Garage"}</BackLink>
        <div className="flex items-end justify-between gap-4 lg:block">
          <h1 className="mt-1 sm:text-5xl">{id ? "Edit vehicle" : "Add a vehicle"}</h1>
          <Car body={v.body} paint={v.paint} road className="w-36 flex-none sm:w-64 lg:mx-auto lg:mt-16 lg:mb-4 lg:w-full" />
        </div>
      </div>

      <div className="mt-4 space-y-4 sm:mt-5 lg:mt-0">
        <section className="panel space-y-6 p-5 sm:p-7">
          <Field label="Name" placeholder="Family wagon" autoComplete="off" required maxLength={60} {...bind("name")} />
          <fieldset>
            <legend className="label">Shape</legend>
            <div className="grid grid-cols-3 gap-2 min-[360px]:grid-cols-4">
              {BODIES.map((b) => (
                <label key={b} className="relative flex cursor-pointer flex-col items-center gap-1 rounded-xl bg-sunken px-1.5 pt-3 pb-2 text-center text-xs leading-tight font-semibold has-checked:bg-ink has-checked:text-on-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)">
                  <input type="radio" name="body" className="tile-input" checked={v.body === b} onChange={() => setV({ ...v, body: b })} />
                  <Car body={b} paint={v.paint} className="w-full max-w-24" />
                  {BODY_LABEL[b]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">Paint <span className="font-normal text-muted">({PAINT_LABEL[v.paint]})</span></legend>
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-12 lg:grid-cols-6 xl:grid-cols-12">
              {PAINTS.map((p) => (
                <label key={p} data-paint={p} title={PAINT_LABEL[p]} className="painted relative grid h-11 cursor-pointer place-items-center rounded-xl has-checked:outline-3 has-checked:outline-offset-2 has-checked:outline-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)">
                  <input type="radio" name="paint" className="tile-input" checked={v.paint === p} onChange={() => setV({ ...v, paint: p })} />
                  <span className="sr-only">{PAINT_LABEL[p]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="panel space-y-5 p-5 sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <Field label="Starting odometer" suffix={unit} inputMode="decimal" required {...bind("startOdometer")} />
            <Field label="On this date" type="date" required {...bind("startDate")} />
          </div>
          <p className="-mt-2 text-sm text-muted">Bringing in older records? Use the date and reading of the earliest one.</p>
        </section>

        <section className="panel space-y-5 p-5 sm:p-7">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Year" suffix="optional" autoComplete="off" inputMode="numeric" {...bind("year")} />
            <Field label="Make" suffix="optional" autoComplete="off" autoCapitalize="words" {...bind("make")} />
            <div className="max-sm:col-span-2"><Field label="Model" suffix="optional" autoComplete="off" autoCapitalize="words" {...bind("model")} /></div>
          </div>
          <Field label="License plate" suffix="optional" autoComplete="off" autoCapitalize="characters" {...bind("plate")} />
        </section>

        <Problem problem={problem} pending={pending} onConfirm={() => submit(true)} />
        <div className="glass save-bar">
          <Submit className="btn btn-main min-h-14 flex-1 text-lg" pending={pending} busy={id ? "Saving" : "Adding"}>{id ? "Save vehicle" : "Add vehicle"}</Submit>
          <Link className="btn min-h-14" href={id ? `/vehicles/${id}` : "/garage"}>Cancel</Link>
        </div>
      </div>
    </form>
  );
}
