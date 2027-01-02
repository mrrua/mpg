import type { Metadata } from "next";
import Link from "next/link";
import { StackChart, TrendChart, type Series } from "@/components/charts";
import { Car } from "@/components/car";
import { Figure } from "@/components/figure";
import { MileBar } from "@/components/mile-bar";
import { ReportFilters } from "@/components/report-filters";
import { requireUser } from "@/lib/auth";
import { breakdown, categorySlots } from "@/lib/breakdown";
import { readFilters } from "@/lib/filters";
import { chartSlots } from "@/lib/looks";
import { costIn, distanceIn, fuelSegments, fuelUse, monthsIn, runningCostPerMetre, spendByCategory, spendByMonth } from "@/lib/metrics";
import { datesFor, garageFor, getCategories, getPrefs } from "@/lib/store";
import {
  costPerDistance, distanceWord, efficiencyLabel, efficiencyValue, formatDistance, formatEfficiency, formatMoney, formatUnitPrice, fromMilli,
} from "@/lib/units";

export const metadata: Metadata = { title: "Reports" };

const SLOTS = 8;
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const prefs = getPrefs(user.id);
  const cats = getCategories(user.id);
  const garage = garageFor(user.id);
  if (!garage.length) return (
    <section data-paint="teal" className="painted overflow-hidden rounded-[28px] px-6 pt-8 sm:grid sm:grid-cols-2 sm:items-end sm:gap-8 sm:px-10 sm:pt-14">
      <div className="pb-8 sm:pb-14">
        <h1 className="text-4xl sm:text-5xl">Nothing to report yet</h1>
        <p className="mt-4 mb-7 max-w-md text-lg">Reports appear once you have a vehicle with some history.</p>
        <Link className="btn btn-paint text-lg" href="/vehicles/new">Add a vehicle</Link>
      </div>
      <Car body="suv" paint="teal" road className="mx-auto w-full max-w-md pb-6" />
    </section>
  );

  const filters = readFilters(params, garage.map((v) => v.id), cats, datesFor(user.id)());
  const { range } = filters;
  const included = new Set(filters.categories);
  const slots = chartSlots(garage);
  const chosen = garage.map((v) => ({ ...v, slot: slots.get(v.id) ?? 0 })).filter((v) => filters.vehicles.includes(v.id));
  const metrics = chosen.map((v) => v.metric);
  const word = distanceWord(prefs.distanceUnit);

  const rows = chosen.map((v) => {
    const distance = distanceIn(v.metric, range);
    const cost = costIn(v.metric, range, included);
    const segments = fuelSegments(v.metric).filter((s) => fuelUse([s], range));
    return { v, distance, cost, segments, fuel: fuelUse(segments, range) };
  });
  const distance = rows.reduce((n, r) => n + r.distance, 0);
  const cost = rows.reduce((n, r) => n + r.cost, 0);
  const fuel = fuelUse(rows.flatMap((r) => r.segments), range);
  const perUnit = (c: number, d: number) => (d > 0 ? formatUnitPrice(costPerDistance(c / d, prefs.distanceUnit), prefs) : null);

  // Colors cover eight vehicles; the table below always lists every one.
  const drawn = rows.filter((r) => r.v.slot > 0);
  const vehicleSeries = (has: (r: (typeof rows)[number]) => boolean): Series[] => drawn.filter(has).map(({ v }) => ({ key: v.id, name: v.name, slot: v.slot }));

  const months = monthsIn(metrics, range);
  const running = new Map(drawn.map((r) => {
    // Before the first cost there's nothing to show. A line along zero would say those miles were free.
    const list = runningCostPerMetre(r.v.metric, range, included, months);
    const first = list.findIndex((x) => x);
    return [r.v.id, list.map((x, i) => (first < 0 || i < first ? null : x))];
  }));
  const costRows = months.map((m, i) => ({
    x: time(`${m}-01`),
    ...Object.fromEntries([...running].map(([id, list]) => [id, list[i] === null ? null : costPerDistance(list[i]!, prefs.distanceUnit)])),
  }));

  const byDate = new Map<string, Record<string, number>>();
  for (const r of drawn)
    for (const { date } of r.segments) {
      // Two tanks finished on one day, as on a long trip, are averaged by distance and fuel.
      const day = r.segments.filter((s) => s.date === date);
      const sum = (key: "distance" | "volume") => day.reduce((n, s) => n + s[key], 0);
      byDate.set(date, { ...byDate.get(date), [r.v.id]: efficiencyValue(sum("distance"), sum("volume"), prefs) });
    }
  const fuelRows = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([d, values]) => ({ x: time(d), ...values }));

  // The first seven categories get their own color. The rest share the last one.
  const catSlots = categorySlots(cats);
  const slotOf = new Map(cats.map((c) => [c.id, catSlots.get(c.id)! < SLOTS ? c.id : "rest"]));
  const spend = spendByCategory(metrics, range, included);
  const rest = cats.filter((c) => slotOf.get(c.id) === "rest" && spend.has(c.id)).map((c) => c.name);
  const spendSeries: Series[] = [
    ...cats.slice(0, SLOTS - 1).map((c) => ({ key: c.id, name: c.name, slot: catSlots.get(c.id)! })),
    { key: "rest", name: rest.length > 2 ? "Everything else" : rest.join(" and "), slot: SLOTS },
  ].filter((s) => [...spend.keys()].some((id) => slotOf.get(id) === s.key));
  const monthRows = spendByMonth(metrics, range, included, months).map((m, i) => {
    const row: Record<string, number> = {};
    for (const [id, c] of m) row[slotOf.get(id)!] = (row[slotOf.get(id)!] ?? 0) + fromMilli(c);
    return { x: time(`${months[i]}-01`), ...row };
  });
  const byCategory = cats.filter((c) => spend.has(c.id)).map((c) => ({ name: c.name, cost: spend.get(c.id)! })).sort((a, b) => b.cost - a.cost);
  const parts = breakdown(metrics, range, included, cats, prefs);
  const back = byCategory.reduce((n, c) => n + Math.min(0, c.cost), 0);
  const biggest = Math.max(1, ...byCategory.map((c) => Math.abs(c.cost)));

  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string"));
  const costSeries = vehicleSeries((r) => running.get(r.v.id)!.some((x) => x !== null));
  const fuelSeries = vehicleSeries((r) => r.segments.length > 0);
  const chart = { currency: prefs.currency };
  // With nothing chosen there's nothing to add up, so say that instead of showing zero.
  const pick = !chosen.length ? "Choose at least one vehicle" : !included.size ? "Choose at least one cost" : null;

  const costShown = !pick && distance > 0;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>Reports</h1>
        <a className="btn" href={`/api/export?${query}`} download>Export CSV</a>
      </div>
      <ReportFilters filters={filters} vehicles={garage.map((v) => ({ id: v.id, name: v.name }))} categories={cats.map((c) => ({ id: c.id, name: c.name }))}>
        <div className="mb-4 grid gap-4 sm:mb-5 sm:gap-5 lg:grid-cols-2">
          <dl className="inked flex flex-col justify-between gap-8 rounded-[28px] p-6 sm:p-8">
            {costShown ? (
              <div className="flex flex-col-reverse justify-end gap-3">
                <dt className="text-lg font-semibold">per {word}<span className="font-normal text-muted">, counting what you chose</span></dt>
                <dd><Figure className="[--max:4.5rem] sm:[--max:6rem]" data-testid="report-cost">{perUnit(cost, distance)!}</Figure></dd>
              </div>
            ) : (
              <div>
                <dt className="text-lg text-muted">Cost per {word}</dt>
                <dd className="mt-1 text-3xl leading-tight font-bold text-balance" data-testid="report-cost">{pick ?? "Not enough data"}</dd>
              </div>
            )}
            <div className="flex flex-wrap gap-x-8 gap-y-4 border-t border-line pt-5">
              <Stat label="Driven" value={formatDistance(distance, prefs)} />
              <Stat label="Spent" value={formatMoney(cost, prefs, { whole: true })} />
              <Stat label="Fuel economy" value={fuel ? formatEfficiency(fuel.distance, fuel.volume, prefs) : "Not enough data"} />
            </div>
          </dl>
          <Panel title={parts.length ? `Where each ${word} goes` : "Spending by category"}>
            {parts.length ? (
              <>
                <MileBar parts={parts} unit={word} />
                {back < 0 && <p className="mt-4 text-sm text-muted">{formatMoney(-back, prefs)} that came back, such as from a sale, is taken off the total cost per {word}.</p>}
              </>
            ) : byCategory.length ? (
              <ul className="space-y-3">
                {byCategory.map((c) => (
                  <li key={c.name}>
                    <div className="flex justify-between gap-3"><span>{c.name}</span><span className="num font-semibold">{formatMoney(c.cost, prefs)}</span></div>
                    <div className="mt-1 h-2 rounded-full" style={{ width: `${(Math.abs(c.cost) / biggest) * 100}%`, background: "var(--s1)" }} />
                  </li>
                ))}
              </ul>
            ) : <Empty>{pick ?? "No chosen costs in these dates"}.</Empty>}
          </Panel>
        </div>

        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
          <Panel title={`Running cost per ${word}`} note="All chosen costs so far, divided by distance so far, at the end of each month.">
            {!pick && costSeries.length ? <TrendChart {...chart} rows={costRows} series={costSeries} kind="unitPrice" x="month" /> : <Empty>{pick ?? "Needs at least two odometer readings in these dates"}.</Empty>}
          </Panel>
          <Panel title="Fuel economy" note={`${efficiencyLabel(prefs)} between full tanks.`}>
            {fuelSeries.length ? <TrendChart {...chart} rows={fuelRows} series={fuelSeries} kind="number" x="day" /> : <Empty>{chosen.length ? "Needs two full tanks in a row" : pick}.</Empty>}
          </Panel>
          <Panel title="Spending by month" className="lg:col-span-2">
            {spendSeries.length ? <StackChart {...chart} rows={monthRows} series={spendSeries} kind="money" x="month" /> : <Empty>{pick ?? "No chosen costs in these dates"}.</Empty>}
          </Panel>
        </div>

        {drawn.length < rows.length && <p className="mt-4 text-muted">The two line charts show your first eight vehicles. The table covers all of them.</p>}

        {rows.length > 0 && <section className="panel mt-4 p-5 sm:mt-5 sm:p-7">
          <h2 className="mb-2">By vehicle</h2>
          {/* Five columns don't fit a phone, so each vehicle gets a short list there. */}
          <ul className="divide-y divide-line sm:hidden">
            {rows.map((r) => (
              <li key={r.v.id} className="py-4 last:pb-0">
                <VehicleLink v={r.v} />
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3">
                  <Stat label={`Cost per ${word}`} value={(!pick && perUnit(r.cost, r.distance)) || "–"} />
                  <Stat label="Fuel economy" value={r.fuel ? formatEfficiency(r.fuel.distance, r.fuel.volume, prefs) : "–"} />
                  <Stat label="Driven" value={formatDistance(r.distance, prefs)} />
                  <Stat label="Spent" value={formatMoney(r.cost, prefs)} />
                </dl>
              </li>
            ))}
          </ul>
          <table className="table table-flush max-sm:hidden">
            <thead><tr><th>Vehicle</th><th className="r">Cost per {word}</th><th className="r">Fuel economy</th><th className="r">Driven</th><th className="r">Spent</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.v.id} className="[&>td]:align-middle">
                  <td><VehicleLink v={r.v} /></td>
                  <td className="r font-bold">{(!pick && perUnit(r.cost, r.distance)) || "–"}</td>
                  <td className="r">{r.fuel ? formatEfficiency(r.fuel.distance, r.fuel.volume, prefs) : "–"}</td>
                  <td className="r">{formatDistance(r.distance, prefs)}</td>
                  <td className="r">{formatMoney(r.cost, prefs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>}
      </ReportFilters>
    </>
  );
}

function VehicleLink({ v }: { v: { id: string; name: string; body: string; paint: string } }) {
  return (
    <Link className="flex items-center gap-3 font-bold hover:underline" href={`/vehicles/${v.id}`}>
      <span data-paint={v.paint} className="painted grid h-11 w-18 flex-none place-items-center rounded-xl px-1.5"><Car body={v.body} paint={v.paint} className="w-full" /></span>
      <span className="min-w-0 break-words">{v.name}</span>
    </Link>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd className="text-xl leading-tight font-bold">{value}</dd></div>;
}
function Panel({ title, note, className = "", children }: { title: string; note?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`panel min-w-0 p-5 sm:p-7 ${className}`}>
      <h2>{title}</h2>
      {note ? <p className="mb-4 text-sm text-muted">{note}</p> : <div className="mb-4" />}
      {children}
    </section>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-muted">{children}</p>;
}
