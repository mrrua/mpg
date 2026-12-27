"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveVehicle, type VehicleInput } from "@/lib/actions";
import { useToday } from "./use-today";
import { ErrorNote, Field, Submit, useSave } from "./ui";

export function VehicleForm({ id, initial, unit }: { id: string | null; initial: VehicleInput; unit: string }) {
  const [v, setV] = useState(initial);
  const { pending, problem, save } = useSave();
  const router = useRouter();
  useToday(!initial.startDate, (d) => setV((o) => (o.startDate ? o : { ...o, startDate: d })));
  const bind = (k: keyof VehicleInput) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <form className="mt-6 max-w-lg space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      const r = await save(() => saveVehicle(id, v));
      if (r) router.push(`/vehicles/${r.id}`);
    }}>
      <Field label="Name" placeholder="Family wagon" autoComplete="off" required maxLength={60} {...bind("name")} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label="Year" suffix="optional" autoComplete="off" inputMode="numeric" {...bind("year")} />
        <Field label="Make" suffix="optional" autoComplete="off" autoCapitalize="words" {...bind("make")} />
        <div className="max-sm:col-span-2"><Field label="Model" suffix="optional" autoComplete="off" autoCapitalize="words" {...bind("model")} /></div>
      </div>
      <Field label="License plate" suffix="optional" autoComplete="off" autoCapitalize="characters" {...bind("plate")} />
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <Field label="Odometer when tracking starts" suffix={unit} inputMode="decimal" required {...bind("startOdometer")} />
        <Field label="On this date" type="date" required {...bind("startDate")} />
      </div>
      <p className="-mt-2 text-sm text-muted">Bringing in older records? Use the date and reading of the earliest one.</p>
      <ErrorNote>{problem?.error}</ErrorNote>
      <div className="flex gap-3">
        <Submit pending={pending} busy={id ? "Saving" : "Adding"}>{id ? "Save vehicle" : "Add vehicle"}</Submit>
        <Link className="btn" href={id ? `/vehicles/${id}` : "/garage"}>Cancel</Link>
      </div>
    </form>
  );
}
