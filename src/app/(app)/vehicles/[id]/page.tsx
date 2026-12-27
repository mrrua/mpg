import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { BackLink, LinkHint } from "@/components/chrome";
import { vehiclePage } from "@/lib/pages";
import { defaultFilter, garageFor, getCategories, type EventRecord } from "@/lib/store";
import { summarize } from "@/lib/summary";
import { distanceWord, formatDate, formatDistance, formatEfficiency, formatMoney, formatVolume } from "@/lib/units";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ all?: string }> };
const PAGE = 50;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await vehiclePage(params)).vehicle.name };
}

export default async function VehiclePage({ params, searchParams }: Props) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const cats = getCategories(user.id);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const credit = new Set(cats.filter((c) => c.credit).map((c) => c.id));
  const v = garageFor(user.id).find((g) => g.id === vehicle.id)!;
  const s = summarize(v.metric, defaultFilter(cats), prefs);
  const shown = (await searchParams).all ? v.events : v.events.slice(0, PAGE);
  const word = distanceWord(prefs.distanceUnit);
  const base = `/vehicles/${v.id}`;

  const title = (e: EventRecord) =>
    e.type === "fuel" ? "Fill-up" : e.items.map((i) => i.description || catName.get(i.categoryId)).join(", ");
  const detail = (e: EventRecord) => {
    const seg = s.segments.get(e.id);
    return [
      e.odometer !== null && formatDistance(e.odometer, prefs),
      e.fuel && formatVolume(e.fuel.volume, prefs),
      seg && formatEfficiency(seg.distance, seg.volume, prefs),
      e.fuel && !e.fuel.fullTank && "partial",
      e.vendor,
    ].filter(Boolean).join(", ");
  };
  const total = (e: EventRecord) => e.items.reduce((n, i) => n + (credit.has(i.categoryId) ? -i.cost : i.cost), 0);

  return (
    <>
      <BackLink href="/garage">Garage</BackLink>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0 break-words">
          <h1>{v.name}</h1>
          <p className="text-muted">{[[v.year, v.make, v.model].filter(Boolean).join(" "), v.plate, v.archived && "Archived"].filter(Boolean).map((part, i) => <Fragment key={i}>{i > 0 && ", "}<span className="inline-block">{part}</span></Fragment>)}</p>
        </div>
        <Link className="btn flex-none" href={`${base}/edit`}>Edit vehicle</Link>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="sign">
          <div className="flex h-full flex-col justify-center px-5 pt-5 pb-3">
            <p className="leading-tight font-semibold">Cost per {word}</p>
            {s.costPer
              ? <p className="mt-1.5 text-6xl leading-none font-extrabold tracking-tight" data-testid="cost-per">{s.costPer}</p>
              : <p className="mt-1 text-xl leading-snug font-bold">Add entries with odometer readings to see this</p>}
            {s.costPer && <p className="mt-2 text-sm">Everything except purchase and sale. <Link className="link-tap font-semibold underline underline-offset-2" href={`/reports?v=${v.id}`}>Choose what counts</Link></p>}
          </div>
        </div>
        <dl className="panel grid grid-cols-2 gap-x-4 gap-y-5 p-5">
          <Stat label="Last tank" value={s.lastEfficiency ?? "Needs two full tanks"} />
          <Stat label="Average" value={s.averageEfficiency ?? "Needs two full tanks"} />
          <Stat label="Odometer" value={formatDistance(s.odometer, prefs)} />
          <Stat label="Spent so far" value={formatMoney(s.spent, prefs, { whole: true })} />
        </dl>
      </div>

      <div className="mt-6 mb-10 grid grid-cols-2 gap-3 sm:flex">
        <Link className="btn btn-main col-span-2" href={`${base}/events/new?type=fuel`}>Add fill-up<LinkHint /></Link>
        <Link className="btn" href={`${base}/events/new?type=service`}>Add service<LinkHint /></Link>
        <Link className="btn" href={`${base}/events/new?type=expense`}>Add other cost<LinkHint /></Link>
      </div>

      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2>History</h2>
        <Link className="link link-tap" href={`${base}/import`}>Import a CSV</Link>
      </div>
      {v.events.length === 0
        ? <p className="panel p-5">Nothing logged yet. Add your next fill-up, or import records you already keep in a spreadsheet.</p>
        : (
          <ul className="panel divide-y divide-line">
            {shown.map((e) => (
              <li key={e.id} className="overflow-hidden first:rounded-t-[9px] last:rounded-b-[9px]">
                <Link href={`${base}/events/${e.id}`} className="relative grid grid-cols-[1fr_auto] gap-x-4 py-3 pr-9 pl-5 -outline-offset-3 hover:bg-page sm:grid-cols-[7.5rem_1fr_auto]">
                  <span className="text-sm text-muted max-sm:order-4 max-sm:col-span-2 sm:pt-0.5">{formatDate(e.date)}</span>
                  <span className="min-w-0 max-sm:contents">
                    <span className="block min-w-0 font-semibold break-words max-sm:order-1">{title(e)}</span>
                    <span className="block min-w-0 text-sm break-words text-muted max-sm:order-3 max-sm:col-span-2">{detail(e)}</span>
                  </span>
                  <span className="num text-right font-semibold max-sm:order-2">{formatMoney(total(e), prefs)}</span>
                  <svg viewBox="0 0 12 12" className="absolute top-1/2 right-4 size-3 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 1.5 8.5 6 4 10.5" /></svg>
                  <LinkHint />
                </Link>
              </li>
            ))}
          </ul>
        )}
      {shown.length < v.events.length && <Link className="btn mt-4" href={`${base}?all=1`} scroll={false}>Show all {v.events.length} entries</Link>}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd className="text-xl leading-tight font-bold">{value}</dd></div>;
}
