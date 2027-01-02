import type { Metadata } from "next";
import Link from "next/link";
import { CarArt } from "@/components/car-art";
import { TrendChart } from "@/components/charts";
import { BackLink, LinkHint } from "@/components/chrome";
import { EntryRow, entryTotal } from "@/components/entry-list";
import { Figure } from "@/components/figure";
import { HistorySearch } from "@/components/history-search";
import { Icon, type IconName } from "@/components/icons";
import { MileBar } from "@/components/mile-bar";
import { NoteList } from "@/components/note-list";
import { ReminderList } from "@/components/reminder-list";
import { breakdown } from "@/lib/breakdown";
import { HISTORY_TYPES, searchHistory } from "@/lib/history";
import { chartSlots } from "@/lib/looks";
import { monthOf, oddReadings } from "@/lib/metrics";
import { notesFor } from "@/lib/notes";
import { vehiclePage } from "@/lib/pages";
import { reminderStates } from "@/lib/reminders";
import { datesFor, defaultFilter, deletedFor, garageFor, getCategories, type EventRecord } from "@/lib/store";
import { summarize } from "@/lib/summary";
import { distanceWord, efficiencyLabel, efficiencyValue, formatDate, formatDistance, formatEfficiency, formatMoney, formatMonth, formatVolume } from "@/lib/units";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const PAGE = 40;
/** What a phone shows before the rest of the page. */
const RECENT = 5;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await vehiclePage(params)).vehicle.name };
}

export default async function VehiclePage({ params, searchParams }: Props) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const categories = getCategories(user.id);
  const cats = { names: new Map(categories.map((c) => [c.id, c.name])), credit: new Set(categories.filter((c) => c.credit).map((c) => c.id)) };
  const filter = defaultFilter(categories);
  const garage = garageFor(user.id);
  const v = garage.find((g) => g.id === vehicle.id)!;
  const s = summarize(v.metric, filter, prefs);
  const parts = breakdown([v.metric], { from: null, to: null }, filter, categories, prefs);
  const search = await searchParams;
  const q = typeof search.q === "string" ? search.q.slice(0, 100) : "";
  const type = HISTORY_TYPES.find((t) => t.key === search.type)?.key ?? "all";
  const searching = !!q.trim() || type !== "all";
  const found = searchHistory(v.events, q, type, cats.names);
  const shown = search.all ? found : found.slice(0, PAGE);
  const short = !search.all && !searching;
  const recent = new Set(shown.slice(0, RECENT));
  const months = Map.groupBy(shown, (e) => monthOf(e.date));
  const monthTotal = (m: string) => found.filter((e) => monthOf(e.date) === m).reduce((n, e) => n + entryTotal(e, cats), 0);
  const word = distanceWord(prefs.distanceUnit);
  const base = `/vehicles/${v.id}`;
  const tanks = [...s.segments.values()].map((t) => ({ x: Date.parse(`${t.date}T00:00:00Z`), tank: efficiencyValue(t.distance, t.volume, prefs) }));

  const today = datesFor(user.id)();
  const due = reminderStates(v, today);

  const odd = oddReadings(v.metric);
  const deleted = deletedFor(user.id).some((d) => d.vehicleId === v.id);

  const others = v.people.filter((o) => o.id !== user.id);
  const notes = v.archived ? [] : notesFor(v, filter, categories, prefs, today);

  const detail = (e: EventRecord) =>
    [e.fuel ? formatVolume(e.fuel.volume, prefs) : e.odometer !== null && formatDistance(e.odometer, prefs), e.fuel && !e.fuel.fullTank && "partial", e.vendor, e.by && e.createdBy !== user.id && `by ${e.by}`].filter(Boolean).join(", ");
  const aside = (e: EventRecord) => {
    const tank = s.segments.get(e.id);
    return tank && formatEfficiency(tank.distance, tank.volume, prefs);
  };

  const every = (() => {
    const p = new URLSearchParams({ ...(q && { q }), ...(type !== "all" && { type }), all: "1" });
    return `${base}?${p}`;
  })();
  const list = (
    <>
      {searching && (
        <p className="mt-4 text-muted" role="status">
          {found.length ? `${found.length} ${found.length === 1 ? "entry" : "entries"}, ${formatMoney(found.reduce((n, e) => n + entryTotal(e, cats), 0), prefs)}` : "Nothing in this car’s history matches."}
        </p>
      )}
      {[...months].map(([m, list]) => (
        <div key={m} className={`mt-6 ${short && !list.some((e) => recent.has(e)) ? "max-lg:hidden" : ""}`}>
          <h3 className="mb-1 flex justify-between gap-3 border-b border-line pb-2 text-sm font-semibold text-muted"><span>{formatMonth(m)}</span><span className="num">{formatMoney(monthTotal(m), prefs)}</span></h3>
          <ul>{list.map((e) => <EntryRow key={e.id} className={short && !recent.has(e) ? "max-lg:hidden" : ""} e={e} detail={detail(e)} aside={aside(e)} cats={cats} prefs={prefs} />)}</ul>
        </div>
      ))}
      {!search.all && found.length > (short ? RECENT : PAGE) && (
        <Link className={`btn mt-5 w-full ${found.length > PAGE ? "" : "lg:hidden"}`} href={every} scroll={false}>Show all {found.length} entries</Link>
      )}
    </>
  );

  return (
    <>
      <section data-paint={v.paint} className="painted -mx-4 -mt-5 overflow-hidden rounded-b-[32px] px-5 pt-3 sm:mx-0 sm:mt-0 sm:rounded-[32px] sm:px-10 sm:pt-6">
        <div className="flex items-center justify-between gap-4">
          <BackLink href="/garage">Garage</BackLink>
          {v.role === "owner" && <Link className="btn btn-ghost min-h-11" href={`${base}/edit`}>Edit vehicle</Link>}
        </div>
        <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-end md:gap-8">
          <div className="pt-4 md:pb-10">
            <h1 className="text-3xl break-words sm:text-4xl">{v.name}</h1>
            <p className="mt-1.5 text-lg">{[[v.year, v.make, v.model].filter(Boolean).join(" "), v.plate, v.archived && "Archived"].filter(Boolean).join(", ")}</p>
            {others.length > 0 && <p className="mt-1">Shared with {new Intl.ListFormat("en-US").format(others.map((o) => o.name))}</p>}
            {s.costPer ? (
              <div className="mt-7">
                <Figure className="[--max:6rem] sm:[--max:8rem]" data-testid="cost-per">{s.costPer}</Figure>
                <p className="mt-3 text-lg font-semibold">per {word}, all in</p>
              </div>
            ) : <p className="mt-6 max-w-sm text-xl leading-snug font-bold">Add entries with odometer readings to see what each {word} costs</p>}
          </div>
          <CarArt v={v} className="mt-4 w-full pb-5 max-md:mx-auto max-md:max-w-lg md:mt-0 md:pb-9" />
        </div>
      </section>

      <div className="mt-4 grid grid-cols-[1fr_1fr] gap-2.5 sm:mt-5 sm:flex">
        <Link className="btn btn-main col-span-2 min-h-14 text-lg sm:min-h-12 sm:text-base" href={`${base}/events/new?type=fuel`}><Icon name="fuel" />Add fill-up<LinkHint /></Link>
        <Link className="btn px-2 whitespace-nowrap sm:px-5" href={`${base}/events/new?type=service`}><Icon name="service" />Add service<LinkHint /></Link>
        <Link className="btn px-2 whitespace-nowrap sm:px-5" href={`${base}/events/new?type=expense`}><Icon name="expense" />Add other cost<LinkHint /></Link>
      </div>

      {odd.length > 0 && (
        <section className="note-warn mt-4 space-y-2 sm:mt-5" aria-label="Odometer readings to check">
          <p><strong>{odd.length === 1 ? "An odometer reading doesn’t" : `${odd.length} odometer readings don’t`} fit the others.</strong> {odd.length === 1 ? "It’s" : "They’re"} left out of the numbers until corrected:</p>
          <ul className="list-disc space-y-3 pl-5">
            {odd.slice(0, 5).map((o) => {
              const text = `${o.id === "start" ? "Starting odometer, " : ""}${formatDistance(o.odometer, prefs)} on ${formatDate(o.date)}`;
              const href = o.id !== "start" ? `${base}/events/${o.id}` : v.role === "owner" ? `${base}/edit` : null;
              return <li key={o.id}>{href ? <Link className="link" href={href}>{text}</Link> : text}, against {formatDistance(o.near.odometer, prefs)} on {formatDate(o.near.date)}</li>;
            })}
            {odd.length > 5 && <li>and {odd.length - 5} more</li>}
          </ul>
        </section>
      )}

      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:grid-rows-[auto_1fr] lg:items-start">
        {due.length > 0 && <div className="lg:col-start-2"><ReminderList base={base} vehicleId={v.id} due={due} prefs={prefs} /></div>}

        <section className="panel p-5 sm:p-7 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2>History</h2>
            <Link className="link link-tap" href={`${base}/import`}>Import a CSV</Link>
          </div>
          {v.events.length === 0 && <p className="mt-3 text-muted">Nothing logged yet. Add your next fill-up, or import records you already keep in a spreadsheet.</p>}
          {v.events.length > RECENT || searching ? <HistorySearch base={base} q={q} type={type}>{list}</HistorySearch> : list}
          {deleted && <p className="mt-5 border-t border-line pt-4"><Link className="link link-tap" href="/deleted">Recently deleted</Link></p>}
        </section>

        <div className="space-y-4 sm:space-y-5 lg:col-start-2">
          {notes.length > 0 && (
            <section className="panel p-5 sm:p-7">
              <h2>Worth knowing</h2>
              <NoteList notes={notes} />
            </section>
          )}
          {parts.length > 0 && (
            <section className="panel p-5 sm:p-7">
              <h2 className="mb-4">Where each {word} goes</h2>
              <MileBar parts={parts} unit={word} />
              <p className="mt-5 border-t border-line pt-4 text-sm text-muted">Everything except purchase and sale. <Link className="link link-tap text-ink" href={`/reports?v=${v.id}`}>Choose what counts</Link></p>
            </section>
          )}
          <section className="panel p-5 sm:p-7">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
              <Stat label="Last tank" value={s.lastEfficiency ?? "Needs two full tanks"} />
              <Stat label="Average" value={s.averageEfficiency ?? "Needs two full tanks"} />
              <Stat label="Odometer" value={formatDistance(s.odometer, prefs)} />
              <Stat label="Spent so far" value={formatMoney(s.spent, prefs, { whole: true })} />
            </dl>
          </section>
          {!due.length && !v.archived && (
            <section className="panel p-5 sm:p-7">
              <h2>Reminders</h2>
              <p className="mt-1 mb-4 text-muted">Add an oil change, registration or anything else that comes round. mpg works out when it’s due from how much you drive.</p>
              <Link className="btn" href={`${base}/reminders/new`}>Add a reminder</Link>
            </section>
          )}
          {tanks.length > 1 && (
            <section className="panel min-w-0 p-5 sm:p-7">
              <h2 className="mb-4">{efficiencyLabel(prefs)}, tank by tank</h2>
              <TrendChart rows={tanks} series={[{ key: "tank", name: v.name, slot: chartSlots(garage).get(v.id) ?? 1 }]} kind="number" x="day" currency={prefs.currency} />
            </section>
          )}
          <section className="panel p-5 sm:p-7">
            <h2 className="mb-2">More for this car</h2>
            <ul>
              <Tool href={`${base}/share`} icon="people" title="Share it" text={others.length ? "See who’s on this car" : "Let someone else log to this car"} />
              <Tool href={`${base}/sale`} icon="page" title="Sale report" text="Its service history on a page for a buyer" />
              <Tool href={`${base}/replace`} icon="swap" title="Keep or replace" text="Compare it with a car you’re considering" />
              {!v.archived && <Tool href="/trip" icon="trip" title="Trip cost" text="What a drive costs in each of your cars" />}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function Tool({ href, icon, title, text }: { href: string; icon: IconName; title: string; text: string }) {
  return (
    <li>
      <Link href={href} className="relative -mx-3 flex items-center gap-3.5 rounded-2xl px-3 py-2.5 hover:bg-sunken">
        <span className="grid size-11 flex-none place-items-center rounded-[13px] bg-sunken"><Icon name={icon} /></span>
        <span className="min-w-0 flex-1"><span className="block font-bold">{title}</span><span className="block text-sm text-muted">{text}</span></span>
        <Icon name="next" className="size-4 text-muted" />
        <LinkHint />
      </Link>
    </li>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd className="mt-0.5 text-xl leading-tight font-bold">{value}</dd></div>;
}
