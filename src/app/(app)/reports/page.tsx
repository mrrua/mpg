import type { Metadata } from "next";
import Link from "next/link";
import { StackChart, TrendChart, type Series } from "@/components/charts";
import { ReportFilters } from "@/components/report-filters";
import { requireUser } from "@/lib/auth";
import { readFilters } from "@/lib/filters";
import { costIn, distanceIn, fuelSegments, fuelUse, monthsIn, runningCostPerMetre, spendByCategory, spendByMonth } from "@/lib/metrics";
import { garageFor, getCategories, getPrefs } from "@/lib/store";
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
    <div className="max-w-md">
      <h1>Nothing to report yet</h1>
      <p className="mt-2 mb-6">Reports appear once you have a vehicle with some history.</p>
      <Link className="btn btn-main" href="/vehicles/new">Add a vehicle</Link>
    </div>
  );

  const filters = readFilters(params, garage.map((v) => v.id), cats);
  const { range } = filters;
  const included = new Set(filters.categories);
  const chosen = garage.map((v, i) => ({ ...v, slot: i + 1 })).filter((v) => filters.vehicles.includes(v.id));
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
  const drawn = rows.filter((r) => r.v.slot <= SLOTS);
  const vehicleSeries = (has: (r: (typeof rows)[number]) => boolean): Series[] => drawn.filter(has).map(({ v }) => ({ key: v.id, name: v.name, slot: v.slot }));

  const months = monthsIn(metrics, range);
  const running = new Map(drawn.map((r) => [r.v.id, runningCostPerMetre(r.v.metric, range, included, months)]));
  const costRows = months.map((m, i) => ({
    x: time(`${m}-01`),
    ...Object.fromEntries([...running].map(([id, list]) => [id, list[i] === null ? null : costPerDistance(list[i]!, prefs.distanceUnit)])),
  }));

  const byDate = new Map<string, Record<string, number>>();
  for (const r of drawn)
    for (const s of r.segments) byDate.set(s.date, { ...byDate.get(s.date), [r.v.id]: efficiencyValue(s.distance, s.volume, prefs) });
  const fuelRows = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([d, values]) => ({ x: time(d), ...values }));

  // The first seven categories get their own color. The rest share the last one.
  const slotOf = new Map(cats.map((c, i) => [c.id, i < SLOTS - 1 ? c.id : "rest"]));
  const spend = spendByCategory(metrics, range, included);
  const spendSeries: Series[] = [
    ...cats.slice(0, SLOTS - 1).map((c, i) => ({ key: c.id, name: c.name, slot: i + 1 })),
    { key: "rest", name: "Everything else", slot: SLOTS },
  ].filter((s) => [...spend.keys()].some((id) => slotOf.get(id) === s.key));
  const monthRows = spendByMonth(metrics, range, included, months).map((m, i) => {
    const row: Record<string, number> = {};
    for (const [id, c] of m) row[slotOf.get(id)!] = (row[slotOf.get(id)!] ?? 0) + fromMilli(c);
    return { x: time(`${months[i]}-01`), ...row };
  });
  const byCategory = cats.filter((c) => spend.has(c.id)).map((c) => ({ name: c.name, cost: spend.get(c.id)! })).sort((a, b) => b.cost - a.cost);
  const biggest = Math.max(1, ...byCategory.map((c) => Math.abs(c.cost)));

  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string"));
  const costSeries = vehicleSeries((r) => running.get(r.v.id)!.some((x) => x !== null));
  const fuelSeries = vehicleSeries((r) => r.segments.length > 0);
  const chart = { currency: prefs.currency };
  // With nothing chosen there's nothing to add up, so say that instead of showing zero.
  const pick = !chosen.length ? "Choose at least one vehicle" : !included.size ? "Choose at least one cost" : null;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>Reports</h1>
        <a className="btn" href={`/api/export?${query}`} download>Export CSV</a>
      </div>
      <ReportFilters filters={filters} vehicles={garage.map((v) => ({ id: v.id, name: v.name }))} categories={cats.map((c) => ({ id: c.id, name: c.name }))}>
        <dl className="panel mb-4 flex flex-wrap gap-x-8 gap-y-5 p-5 md:grid md:grid-cols-[2fr_1fr_1fr_1fr] md:items-end">
          <div className="max-md:w-full">
            <dt className="text-muted">Cost per {word}</dt>
            <dd className={!pick && distance > 0 ? "mt-2 text-5xl leading-none font-extrabold tracking-tight" : "text-xl font-bold"} data-testid="report-cost">{pick ?? perUnit(cost, distance) ?? "Not enough data"}</dd>
          </div>
          <Stat label="Driven" value={formatDistance(distance, prefs)} />
          <Stat label="Spent" value={formatMoney(cost, prefs, { whole: true })} />
          <Stat label="Fuel economy" value={fuel ? formatEfficiency(fuel.distance, fuel.volume, prefs) : "Not enough data"} />
        </dl>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={`Running cost per ${word}`} note="All chosen costs so far, divided by distance so far, at the end of each month.">
            {!pick && costSeries.length ? <TrendChart {...chart} rows={costRows} series={costSeries} kind="unitPrice" x="month" /> : <Empty>{pick ?? "Needs at least two odometer readings in these dates"}.</Empty>}
          </Panel>
          <Panel title="Fuel economy" note={`${efficiencyLabel(prefs)} between full tanks.`}>
            {fuelSeries.length ? <TrendChart {...chart} rows={fuelRows} series={fuelSeries} kind="number" x="day" /> : <Empty>{chosen.length ? "Needs two full tanks in a row" : pick}.</Empty>}
          </Panel>
          <Panel title="Spending by month">
            {spendSeries.length ? <StackChart {...chart} rows={monthRows} series={spendSeries} kind="money" x="month" /> : <Empty>{pick ?? "No chosen costs in these dates"}.</Empty>}
          </Panel>
          <Panel title="Spending by category">
            {byCategory.length ? (
              <ul className="space-y-3">
                {byCategory.map((c) => (
                  <li key={c.name}>
                    <div className="flex justify-between gap-3"><span>{c.name}</span><span className="num font-semibold">{formatMoney(c.cost, prefs)}</span></div>
                    <div className="mt-1 h-2 rounded-r-sm" style={{ width: `${(Math.abs(c.cost) / biggest) * 100}%`, background: "var(--s1)" }} />
                  </li>
                ))}
              </ul>
            ) : <Empty>{pick ?? "No chosen costs in these dates"}.</Empty>}
          </Panel>
        </div>

        {drawn.length < rows.length && <p className="mt-4 text-muted">The two line charts show your first eight vehicles. The table covers all of them.</p>}

        {rows.length > 0 && <section className="panel mt-4 p-5">
          <h2 className="mb-2">By vehicle</h2>
          {/* Five columns don't fit a phone, so each vehicle gets a short list there. */}
          <ul className="divide-y divide-line sm:hidden">
            {rows.map((r) => (
              <li key={r.v.id} className="py-4 last:pb-0">
                <Link className="link link-tap" href={`/vehicles/${r.v.id}`}>{r.v.name}</Link>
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
                <tr key={r.v.id}>
                  <td><Link className="link link-tap" href={`/vehicles/${r.v.id}`}>{r.v.name}</Link></td>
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

function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd className="text-xl leading-tight font-bold">{value}</dd></div>;
}
function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="panel min-w-0 p-5">
      <h2>{title}</h2>
      {note ? <p className="mb-4 text-sm text-muted">{note}</p> : <div className="mb-4" />}
      {children}
    </section>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-muted">{children}</p>;
}
