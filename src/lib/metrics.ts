/** All calculations, as pure functions over stored units (metres, millilitres, money thousandths). */
import { plausibleDate } from "./entry";

export type MetricItem = { categoryId: string; cost: number; credit: boolean };
export type MetricEvent = {
  id: string;
  date: string;
  odometer: number | null;
  fuel: { volume: number; fullTank: boolean; missedPrevious: boolean } | null;
  items: MetricItem[];
};
export type MetricVehicle = { startDate: string; startOdometer: number; events: MetricEvent[] };
/** Inclusive on both ends. Null means no limit. */
export type Range = { from: string | null; to: string | null };

export type Reading = { date: string; odometer: number };
export type FuelSegment = { date: string; eventId: string; odometer: number; distance: number; volume: number };

const DAY = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY;
export const addDays = (iso: string, n: number) =>
  new Date((dayNumber(iso) + n) * DAY).toISOString().slice(0, 10);

const inRange = (date: string, r: Range) => (!r.from || date >= r.from) && (!r.to || date <= r.to);

export type Point = Reading & { id: string; mine: boolean };

/** The most readings that agree with each other. One typo gets the blame, not everything logged after it. */
export function agreeing(points: Point[]): Set<Point> {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer);
  const values = [...new Set(sorted.map((p) => p.odometer))].sort((a, b) => a - b);
  const rank = new Map(values.map((v, i) => [v, i + 1]));
  type Chain = { score: number; point: Point; prev: Chain | null };
  // Best chain ending at or below each odometer rank (a Fenwick tree), so thousands of rows stay quick.
  const tree: (Chain | null)[] = Array(values.length + 1).fill(null);
  let best: Chain | null = null;
  for (const point of sorted) {
    const at = rank.get(point.odometer)!;
    let prev: Chain | null = null;
    for (let i = at; i > 0; i -= i & -i) if (tree[i] && tree[i]!.score > (prev?.score ?? 0)) prev = tree[i];
    // On a tie, what's already logged is believed over the file.
    const chain: Chain = { score: (prev?.score ?? 0) + (point.mine ? 1.000001 : 1), point, prev };
    for (let i = at; i <= values.length; i += i & -i) if (!tree[i] || tree[i]!.score < chain.score) tree[i] = chain;
    // Between two that can't both be right, the lower is likelier: an extra digit adds far more than a day's driving.
    if (!best || chain.score > best.score || (prev && chain.score === best.score && point.odometer < best.point.odometer)) best = chain;
  }
  const out = new Set<Point>();
  for (let c = best; c; c = c.prev) out.add(c.point);
  return out;
}

/** A reading that can't be right, with one it contradicts. Its id is “start” for the car's starting odometer. */
export type OddReading = Reading & { id: string; near: Reading };

/** Sorts the readings into the ones that agree, in order, and the ones that don't. */
function sortReadings(v: MetricVehicle): { good: Reading[]; odd: Point[] } {
  const points: Point[] = [
    { id: "start", date: v.startDate, odometer: v.startOdometer, mine: true },
    ...v.events.flatMap((e) => (e.odometer === null ? [] : [{ id: e.id, date: e.date, odometer: e.odometer, mine: true }])),
  ];
  const good = agreeing(points);
  return { good: [...good].reverse().map(({ date, odometer }) => ({ date, odometer })), odd: points.filter((p) => !good.has(p)) };
}

/** Odometer readings in order. One that doesn't fit the others can't be right, so it is left out. */
export const readings = (v: MetricVehicle): Reading[] => sortReadings(v).good;

export function oddReadings(v: MetricVehicle): OddReading[] {
  const { good, odd } = sortReadings(v);
  return odd.flatMap(({ id, date, odometer }) => {
    const near = odometerConflict(good, date, odometer);
    return near ? [{ id, date, odometer, near }] : [];
  });
}

/** Odometer at the start of a day, estimated between the readings on either side. */
export function odometerAt(list: Reading[], date: string): number {
  const i = list.findIndex((r) => r.date >= date);
  if (i === -1) return list[list.length - 1].odometer;
  if (i === 0 || list[i].date === date) return list[i].odometer;
  const a = list[i - 1];
  const b = list[i];
  const share = (dayNumber(date) - dayNumber(a.date)) / (dayNumber(b.date) - dayNumber(a.date));
  return a.odometer + (b.odometer - a.odometer) * share;
}

export function distanceIn(v: MetricVehicle, range: Range, list = readings(v)): number {
  const from = range.from ? odometerAt(list, range.from) : list[0].odometer;
  const to = range.to ? odometerAt(list, addDays(range.to, 1)) : list[list.length - 1].odometer;
  return Math.max(0, to - from);
}

export type CategoryFilter = ReadonlySet<string>;

export function costIn(v: MetricVehicle, range: Range, included: CategoryFilter): number {
  let total = 0;
  for (const e of v.events) {
    if (!inRange(e.date, range)) continue;
    for (const i of e.items) if (included.has(i.categoryId)) total += i.credit ? -i.cost : i.cost;
  }
  return total;
}

/** Money thousandths per metre, or null when no distance was driven. */
export function costPerMetre(v: MetricVehicle, range: Range, included: CategoryFilter): number | null {
  const distance = distanceIn(v, range);
  return distance > 0 ? costIn(v, range, included) / distance : null;
}

/** Fuel use from one full tank to the next. Partial fills add up; a missed fill-up restarts the count, and so does a reading that doesn't fit. */
export function fuelSegments(v: MetricVehicle): FuelSegment[] {
  const fills = v.events
    .filter((e) => e.fuel && e.odometer !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.odometer! - b.odometer!);
  const odd = new Set(sortReadings(v).odd.map((p) => p.id));
  const out: FuelSegment[] = [];
  let anchor: number | null = null;
  let volume = 0;
  for (const e of fills) {
    const fuel = e.fuel!;
    if (odd.has(e.id)) { anchor = null; continue; }
    if (fuel.missedPrevious) anchor = null;
    volume += fuel.volume;
    if (!fuel.fullTank) continue;
    if (anchor !== null && e.odometer! > anchor) {
      out.push({ date: e.date, eventId: e.id, odometer: e.odometer!, distance: e.odometer! - anchor, volume });
    }
    anchor = e.odometer!;
    volume = 0;
  }
  return out;
}

export type OpenTank = { date: string; odometer: number; volume: number; cost: number };

/** The last full tank, plus any partial fills since: what the next full tank is measured from. */
export function openTank(v: MetricVehicle): OpenTank | null {
  const fills = v.events
    .filter((e) => e.fuel && e.odometer !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.odometer! - b.odometer!);
  const odd = new Set(sortReadings(v).odd.map((p) => p.id));
  let open: OpenTank | null = null;
  for (const e of fills) {
    if (odd.has(e.id)) { open = null; continue; }
    if (e.fuel!.missedPrevious) open = null;
    if (e.fuel!.fullTank) open = { date: e.date, odometer: e.odometer!, volume: 0, cost: 0 };
    else if (open) {
      const { odometer, volume, cost }: OpenTank = open;
      open = { date: e.date, odometer, volume: volume + e.fuel!.volume, cost: cost + e.items.reduce((n, i) => n + i.cost, 0) };
    }
  }
  return open;
}

export function fuelUse(segments: FuelSegment[], range: Range): { distance: number; volume: number } | null {
  let distance = 0;
  let volume = 0;
  for (const s of segments) {
    if (!inRange(s.date, range)) continue;
    distance += s.distance;
    volume += s.volume;
  }
  return volume > 0 ? { distance, volume } : null;
}

export function spendByCategory(vs: MetricVehicle[], range: Range, included: CategoryFilter): Map<string, number> {
  const out = new Map<string, number>();
  for (const v of vs)
    for (const e of v.events) {
      if (!inRange(e.date, range)) continue;
      for (const i of e.items)
        if (included.has(i.categoryId)) out.set(i.categoryId, (out.get(i.categoryId) ?? 0) + (i.credit ? -i.cost : i.cost));
    }
  return out;
}

export const monthOf = (iso: string) => iso.slice(0, 7);
const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** Every month touched by the data inside the range, with no gaps. Dates too far out to be real are left out, so the list stays short. */
export function monthsIn(vs: MetricVehicle[], range: Range): string[] {
  const dates = vs.flatMap((v) => [v.startDate, ...v.events.map((e) => e.date)]).filter((d) => plausibleDate(d) && inRange(d, range));
  if (!dates.length) return [];
  dates.sort();
  const out: string[] = [];
  let [y, m] = dates[0].split("-").map(Number);
  const last = monthOf(dates[dates.length - 1]);
  for (;;) {
    const month = `${y}-${String(m).padStart(2, "0")}`;
    if (month > last) return out;
    out.push(month);
    if (++m > 12) { m = 1; y++; }
  }
}

/** Cost per metre from the start of the range up to the end of each month. */
export function runningCostPerMetre(
  v: MetricVehicle, range: Range, included: CategoryFilter, months: string[],
): (number | null)[] {
  const list = readings(v);
  const first = monthOf(list[0].date);
  const last = monthOf([list[list.length - 1].date, ...v.events.map((e) => e.date)].sort().at(-1)!);
  return months.map((month) => {
    if (month < first || month > last) return null;
    const end = monthEnd(month);
    const slice = { from: range.from, to: range.to && range.to < end ? range.to : end };
    const distance = distanceIn(v, slice, list);
    return distance > 0 ? costIn(v, slice, included) / distance : null;
  });
}

export function spendByMonth(vs: MetricVehicle[], range: Range, included: CategoryFilter, months: string[]) {
  return months.map((month) =>
    spendByCategory(
      vs,
      {
        from: range.from && range.from > `${month}-01` ? range.from : `${month}-01`,
        to: range.to && range.to < monthEnd(month) ? range.to : monthEnd(month),
      },
      included,
    ),
  );
}

/** The nearest readings a new one contradicts: lower than an earlier date, or higher than a later one. */
export function odometerConflict(list: Reading[], date: string, odometer: number): Reading | null {
  const before = list.filter((r) => r.date < date && r.odometer > odometer).at(-1);
  return before ?? list.find((r) => r.date > date && r.odometer < odometer) ?? null;
}
