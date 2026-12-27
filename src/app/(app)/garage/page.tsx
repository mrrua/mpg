import type { Metadata } from "next";
import Link from "next/link";
import { LinkHint } from "@/components/chrome";
import { requireUser } from "@/lib/auth";
import { defaultFilter, garageFor, getCategories, getPrefs, type GarageVehicle } from "@/lib/store";
import { summarize } from "@/lib/summary";
import { distanceWord, formatDistance } from "@/lib/units";

export const metadata: Metadata = { title: "Garage" };

export default async function Garage() {
  const user = await requireUser();
  const prefs = getPrefs(user.id);
  const filter = defaultFilter(getCategories(user.id));
  const all = garageFor(user.id);
  const active = all.filter((v) => !v.archived);
  const archived = all.filter((v) => v.archived);

  if (!all.length) return (
    <div className="max-w-md">
      <h1>Your garage is empty</h1>
      <p className="mt-2 mb-6">Add a vehicle with its current odometer reading. Then log fill-ups and service to see what each {distanceWord(prefs.distanceUnit)} costs.</p>
      <Link className="btn btn-main" href="/vehicles/new">Add a vehicle</Link>
    </div>
  );

  const card = (v: GarageVehicle) => {
    const s = summarize(v.metric, filter, prefs);
    const details = [v.year, v.make, v.model].filter(Boolean).join(" ");
    return (
      <li key={v.id} className="panel flex flex-col p-5">
        <h2 className="text-xl"><Link href={`/vehicles/${v.id}`} className="break-words hover:underline">{v.name}</Link></h2>
        {details && <p className="text-muted">{details}</p>}
        <dl className="mt-4 mb-5 grid grid-cols-2 gap-x-4 gap-y-3">
          <div className="col-span-2">
            <dt className="text-sm text-muted">Cost per {distanceWord(prefs.distanceUnit)}</dt>
            <dd className={s.costPer ? "mt-1 text-4xl leading-none font-extrabold tracking-tight" : "font-semibold"}>{s.costPer ?? "Not enough data yet"}</dd>
          </div>
          <div><dt className="text-sm text-muted">Last tank</dt><dd className="font-semibold">{s.lastEfficiency ?? "Needs two full tanks"}</dd></div>
          <div><dt className="text-sm text-muted">Odometer</dt><dd className="font-semibold">{formatDistance(s.odometer, prefs)}</dd></div>
        </dl>
        <div className="mt-auto flex gap-3">
          {!v.archived && <Link className="btn btn-main flex-1" href={`/vehicles/${v.id}/events/new?type=fuel`} aria-label={`Add fill-up for ${v.name}`}>Add fill-up<LinkHint /></Link>}
          <Link className="btn flex-1" href={`/vehicles/${v.id}`} aria-label={`View history for ${v.name}`}>History<LinkHint /></Link>
        </div>
      </li>
    );
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1>Garage</h1>
        <Link className="btn" href="/vehicles/new">Add a vehicle</Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{active.map(card)}</ul>
      {archived.length > 0 && (
        <details className="group mt-8" open={!active.length}>
          <summary className="flex min-h-11 w-fit list-none items-center gap-2 font-bold [&::-webkit-details-marker]:hidden">
            <svg viewBox="0 0 12 12" className="size-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 1.5 8.5 6 4 10.5" /></svg>
            <span className="pt-0.5">Archived vehicles ({archived.length})</span>
          </summary>
          <ul className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{archived.map(card)}</ul>
        </details>
      )}
    </>
  );
}
