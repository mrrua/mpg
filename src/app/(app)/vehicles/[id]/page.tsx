import type { Metadata } from "next";
import Link from "next/link";
import { CarArt } from "@/components/car-art";
import { TrendChart } from "@/components/charts";
import { BackLink, LinkHint } from "@/components/chrome";
import { EntryRow, entryTotal } from "@/components/entry-list";
import { Figure } from "@/components/figure";
import { Icon } from "@/components/icons";
import { MileBar } from "@/components/mile-bar";
import { ReminderList } from "@/components/reminder-list";
import { breakdown } from "@/lib/breakdown";
import { chartSlots } from "@/lib/looks";
import { monthOf } from "@/lib/metrics";
import { vehiclePage } from "@/lib/pages";
import { reminderStates } from "@/lib/reminders";
import { defaultFilter, garageFor, getCategories, type EventRecord } from "@/lib/store";
import { summarize } from "@/lib/summary";
import { distanceWord, efficiencyLabel, efficiencyValue, formatDistance, formatEfficiency, formatMoney, formatMonth, formatVolume } from "@/lib/units";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ all?: string }> };
const PAGE = 40;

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
  const shown = (await searchParams).all ? v.events : v.events.slice(0, PAGE);
  const months = Map.groupBy(shown, (e) => monthOf(e.date));
  const monthTotal = (m: string) => v.events.filter((e) => monthOf(e.date) === m).reduce((n, e) => n + entryTotal(e, cats), 0);
  const word = distanceWord(prefs.distanceUnit);
  const base = `/vehicles/${v.id}`;
  const tanks = [...s.segments.values()].map((t) => ({ x: Date.parse(`${t.date}T00:00:00Z`), tank: efficiencyValue(t.distance, t.volume, prefs) }));

  const due = reminderStates(v, new Date().toISOString().slice(0, 10));

  const detail = (e: EventRecord) =>
    [e.fuel ? formatVolume(e.fuel.volume, prefs) : e.odometer !== null && formatDistance(e.odometer, prefs), e.fuel && !e.fuel.fullTank && "partial", e.vendor].filter(Boolean).join(", ");
  const aside = (e: EventRecord) => {
    const tank = s.segments.get(e.id);
    return tank && formatEfficiency(tank.distance, tank.volume, prefs);
  };

  return (
    <>
      <section data-paint={v.paint} className="painted -mx-4 -mt-5 overflow-hidden rounded-b-[32px] px-5 pt-3 sm:mx-0 sm:mt-0 sm:rounded-[32px] sm:px-10 sm:pt-6">
        <div className="flex items-center justify-between gap-4">
          <BackLink href="/garage">Garage</BackLink>
          <Link className="btn btn-ghost min-h-11" href={`${base}/edit`}>Edit vehicle</Link>
        </div>
        <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-end md:gap-8">
          <div className="pt-4 md:pb-10">
            <h1 className="text-3xl break-words sm:text-4xl">{v.name}</h1>
            <p className="mt-1.5 text-lg">{[[v.year, v.make, v.model].filter(Boolean).join(" "), v.plate, v.archived && "Archived"].filter(Boolean).join(", ")}</p>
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

      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:items-start">
        <div className="space-y-4 sm:space-y-5 lg:order-2">
          {due.length > 0 && <ReminderList base={base} vehicleId={v.id} due={due} prefs={prefs} />}
          {parts.length > 0 && (
            <section className="panel p-5 sm:p-7">
              <h2 className="mb-4">Where each {word} goes</h2>
              <MileBar parts={parts} unit={word} />
              <p className="mt-5 border-t border-line pt-4 text-sm text-muted">Everything except purchase and sale. <Link className="link link-tap text-ink" href={`/reports?v=${v.id}`}>Choose what counts</Link></p>
              <p className="mt-2 text-sm"><Link className="link link-tap" href="/trip">Work out what a trip costs</Link></p>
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
        </div>

        <section className="panel p-5 sm:p-7">
          <div className="flex items-baseline justify-between gap-3">
            <h2>History</h2>
            <Link className="link link-tap" href={`${base}/import`}>Import a CSV</Link>
          </div>
          {v.events.length === 0 && <p className="mt-3 text-muted">Nothing logged yet. Add your next fill-up, or import records you already keep in a spreadsheet.</p>}
          {[...months].map(([m, list]) => (
            <div key={m} className="mt-6">
              <h3 className="mb-1 flex justify-between gap-3 border-b border-line pb-2 text-sm font-semibold text-muted"><span>{formatMonth(m)}</span><span className="num">{formatMoney(monthTotal(m), prefs)}</span></h3>
              <ul>{list.map((e) => <EntryRow key={e.id} e={e} detail={detail(e)} aside={aside(e)} cats={cats} prefs={prefs} />)}</ul>
            </div>
          ))}
          {shown.length < v.events.length && <Link className="btn mt-5 w-full" href={`${base}?all=1`} scroll={false}>Show all {v.events.length} entries</Link>}
        </section>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd className="mt-0.5 text-xl leading-tight font-bold">{value}</dd></div>;
}
