import type { Metadata } from "next";
import Link from "next/link";
import { Car } from "@/components/car";
import { CarArt } from "@/components/car-art";
import { StackChart } from "@/components/charts";
import { LinkHint } from "@/components/chrome";
import { EntryRow } from "@/components/entry-list";
import { Figure } from "@/components/figure";
import { Icon } from "@/components/icons";
import { NoteList } from "@/components/note-list";
import { requireUser } from "@/lib/auth";
import { chartSlots } from "@/lib/looks";
import { costIn } from "@/lib/metrics";
import { notesFor } from "@/lib/notes";
import { reminderStates, reminderText } from "@/lib/reminders";
import { defaultFilter, deletedFor, garageFor, getCategories, getPrefs, type GarageVehicle } from "@/lib/store";
import { summarize } from "@/lib/summary";
import { distanceWord, formatDistance, fromMilli } from "@/lib/units";

export const metadata: Metadata = { title: "Garage" };
const MONTHS = 6;

export default async function Garage() {
  const user = await requireUser();
  const prefs = getPrefs(user.id);
  const categories = getCategories(user.id);
  const filter = defaultFilter(categories);
  const all = garageFor(user.id);
  const active = all.filter((v) => !v.archived);
  const archived = all.filter((v) => v.archived);
  const word = distanceWord(prefs.distanceUnit);

  if (!all.length) return (
    <section data-paint="yellow" className="painted overflow-hidden rounded-[28px] px-6 pt-8 sm:grid sm:grid-cols-2 sm:items-end sm:gap-8 sm:px-10 sm:pt-14">
      <div className="pb-8 sm:pb-14">
        <h1 className="text-4xl sm:text-5xl">Your garage is empty</h1>
        <p className="mt-4 mb-7 max-w-md text-lg">Add a vehicle with its current odometer reading. Then log fill-ups and service to see what each {word} costs.</p>
        <Link className="btn btn-paint text-lg" href="/vehicles/new">Add a vehicle</Link>
        {deletedFor(user.id).length > 0 && <p className="mt-5"><Link className="link link-tap" href="/deleted">Bring back something you deleted</Link></p>}
      </div>
      <Car body="hatchback" paint="yellow" road className="mx-auto w-full max-w-md pb-6" />
    </section>
  );

  const today = new Date().toISOString().slice(0, 10);
  const single = active.length === 1;
  const card = (v: GarageVehicle) => {
    const s = summarize(v.metric, filter, prefs);
    const due = v.archived ? [] : reminderStates(v, today).filter((r) => r.state !== "later");
    const details = [v.year, v.make, v.model].filter(Boolean).join(" ");
    return (
      <li key={v.id} data-paint={v.paint} className={`painted relative flex flex-col overflow-hidden rounded-[28px] p-5 sm:p-7 ${single ? "md:grid md:grid-cols-[2fr_3fr] md:grid-rows-[auto_1fr] md:gap-x-8 md:gap-y-6 lg:gap-x-10" : ""}`}>
        <div className="min-w-0">
          <h2 className="text-2xl break-words"><Link href={`/vehicles/${v.id}`} className="after:absolute after:inset-0 after:rounded-[28px]">{v.name}<LinkHint /></Link></h2>
          <p className="mt-1">{details || "\u00a0"}</p>
        </div>
        <div className={single ? "md:col-start-2 md:row-span-2 md:row-start-1 md:self-center" : ""}><CarArt v={v} className={`mx-auto my-4 w-full ${single ? "max-w-2xl" : "max-w-sm"}`} /></div>
        <div className="mt-auto flex items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            {s.costPer
              ? <p><Figure className="[--max:3.75rem]">{s.costPer}</Figure><span className="mt-2 block font-semibold">per {word}</span></p>
              : <p className="max-w-44 text-lg leading-snug font-bold">Log a few entries to see your cost per {word}</p>}
          </div>
          {!v.archived && <Link className="btn btn-paint z-1 flex-none" href={`/vehicles/${v.id}/events/new?type=fuel`} aria-label={`Add fill-up for ${v.name}`}><Icon name="fuel" />Fill-up<LinkHint /></Link>}
        </div>
        <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 border-t pt-3.5 font-semibold" style={{ borderColor: "color-mix(in srgb, var(--on-paint) 25%, transparent)" }}>
          <span>{s.lastEfficiency ? <>{s.lastEfficiency}<span className="font-normal"> last tank</span></> : "No fuel economy yet"}</span>
          <span className="num">{formatDistance(s.odometer, prefs)}</span>
        </p>
        {due.length > 0 && (
          <p className="mt-3 flex items-start gap-2.5 rounded-2xl bg-on-paint px-3.5 py-2.5 text-paint">
            <Icon name="service" className="mt-0.5 size-5" />
            <span className="min-w-0 break-words"><strong>{due[0].name}.</strong> {reminderText(due[0], prefs)}{due.length > 1 && `, and ${due.length - 1} more`}</span>
          </p>
        )}
      </li>
    );
  };
  const grid = `grid gap-4 sm:gap-5 ${single ? "" : active.length === 2 || active.length === 4 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3"}`;

  // The last six months, counted from the newest entry so a quiet garage still shows something.
  const entries = all.flatMap((v) => v.events.map((e) => ({ e, v }))).sort((a, b) => b.e.date.localeCompare(a.e.date) || b.e.createdAt.getTime() - a.e.createdAt.getTime());
  const newest = entries[0]?.e.date;
  const months = newest ? Array.from({ length: MONTHS }, (_, i) => {
    const [y, m] = newest.split("-").map(Number);
    return { from: new Date(Date.UTC(y, m - MONTHS + i, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(y, m - MONTHS + i + 1, 0)).toISOString().slice(0, 10) };
  }) : [];
  const slots = chartSlots(all);
  const spend = months.map((r) => ({
    x: Date.parse(`${r.from}T00:00:00Z`),
    ...Object.fromEntries(all.filter((v) => slots.has(v.id)).map((v) => [v.id, fromMilli(costIn(v.metric, r, filter))])),
  }));
  const spenders = all.filter((v) => slots.has(v.id) && months.some((r) => costIn(v.metric, r, filter) !== 0)).map((v) => ({ key: v.id, name: v.name, slot: slots.get(v.id)! }));
  const cats = { names: new Map(categories.map((c) => [c.id, c.name])), credit: new Set(categories.filter((c) => c.credit).map((c) => c.id)) };

  // One from each car before a second from any.
  const perCar = active.map((v) => notesFor(v, filter, categories, prefs, today).map((n) => ({ ...n, car: active.length > 1 ? v.name : undefined, href: `/vehicles/${v.id}` })));
  const notes = [0, 1, 2].flatMap((i) => perCar.flatMap((list) => list[i] ?? []));

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>Garage</h1>
        <div className="flex gap-2.5">
          {active.length > 0 && <Link className="btn" href="/trip">Trip cost</Link>}
          <Link className="btn" href="/vehicles/new">Add a vehicle</Link>
        </div>
      </div>
      <ul className={grid}>{active.map(card)}</ul>

      {notes.length > 0 && (
        <section className="panel mt-4 p-5 sm:mt-5 sm:p-7">
          <h2>Worth knowing</h2>
          <NoteList notes={notes.slice(0, 3)} />
        </section>
      )}

      {entries.length > 0 && (
        <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 md:grid-cols-2">
          <section className="panel min-w-0 p-5 sm:p-7">
            <h2 className="mb-4">Spending by month</h2>
            {spenders.length ? <StackChart rows={spend} series={spenders} kind="money" x="month" currency={prefs.currency} /> : <p className="text-muted">No costs in the last six months.</p>}
          </section>
          <section className="panel min-w-0 p-5 sm:p-7">
            <h2 className="mb-2">Latest entries</h2>
            <ul>{entries.slice(0, 5).map(({ e, v }) => <EntryRow key={e.id} e={e} detail={[all.length > 1 ? v.name : e.vendor, e.by && e.createdBy !== user.id && `by ${e.by}`].filter(Boolean).join(", ")} cats={cats} prefs={prefs} />)}</ul>
          </section>
        </div>
      )}

      {archived.length > 0 && (
        <details className="group mt-8" open={!active.length}>
          <summary className="flex min-h-11 w-fit list-none items-center gap-2 font-bold [&::-webkit-details-marker]:hidden">
            <Icon name="next" className="size-4 transition-transform group-open:rotate-90" />Archived vehicles ({archived.length})
          </summary>
          <ul className="mt-2 grid gap-4 sm:gap-5 md:grid-cols-2">{archived.map(card)}</ul>
        </details>
      )}
    </>
  );
}
