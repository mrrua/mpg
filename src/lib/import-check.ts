import { fuelSegments, odometerConflict, type FuelSegment, type MetricEvent, type Reading } from "./metrics";

export type Entry = Pick<MetricEvent, "id" | "date" | "odometer" | "fuel">;
/** A reading that can't be right, with one it contradicts. */
export type OddReading = { id: string; date: string; odometer: number; near: Reading };
export type ImportCheck = { odd: OddReading[]; gaps: FuelSegment[] };

/** About 150 MPG, in metres per millilitre. Past this, fuel is missing whatever the vehicle. */
const IMPOSSIBLE = 63.8;
/** One missing fill-up roughly doubles a tank's MPG. Town and highway driving differ by less than this. */
const SUSPICIOUS = 1.75;

type Point = Reading & { id: string; mine: boolean };

/** The most readings that agree with each other. One typo gets the blame, not everything logged after it. */
function agreeing(points: Point[]): Set<Point> {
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
    if (!best || chain.score > best.score) best = chain;
  }
  const out = new Set<Point>();
  for (let c = best; c; c = c.prev) out.add(c.point);
  return out;
}

function check(start: Reading, logged: Entry[], rows: Entry[]): ImportCheck {
  const points: Point[] = [
    { ...start, id: "start", mine: true },
    ...[logged, rows].flatMap((list, n) => list.flatMap(({ id, date, odometer }) => (odometer === null ? [] : [{ id, date, odometer, mine: n === 0 }]))),
  ];
  const good = agreeing(points);
  const list = [...good].reverse();
  const odd = points.flatMap((p) => {
    const near = good.has(p) ? null : odometerConflict(list, p.date, p.odometer);
    return near ? [{ id: p.id, date: p.date, odometer: p.odometer, near: { date: near.date, odometer: near.odometer } }] : [];
  });

  // A fill-up with a bad reading is left out, and so is the tank that would have run across it.
  const bad = new Set(odd.map((o) => o.id));
  const fills = [...logged, ...rows].filter((e) => e.fuel && e.odometer !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.odometer! - b.odometer!);
  let broken = false;
  const events = fills.flatMap((e) => {
    if (bad.has(e.id)) { broken = true; return []; }
    const event: MetricEvent = { ...e, items: [], fuel: { ...e.fuel!, missedPrevious: e.fuel!.missedPrevious || broken } };
    broken = false;
    return [event];
  });
  const tanks = fuelSegments({ startDate: start.date, startOdometer: start.odometer, events });
  const rates = tanks.map((t) => t.distance / t.volume).sort((a, b) => a - b);
  const usual = rates.length > 3 ? rates[Math.floor((rates.length - 1) / 2)] : Infinity;
  const gaps = tanks.filter((t) => t.distance / t.volume > Math.min(IMPOSSIBLE, usual * SUSPICIOUS));
  return { odd, gaps };
}

/** What importing these rows would leave looking wrong. Problems that were there already aren't blamed on the file. */
export function checkImport(start: Reading, logged: Entry[], rows: Entry[]): ImportCheck {
  if (!rows.length) return { odd: [], gaps: [] };
  const before = check(start, logged, []);
  const after = check(start, logged, rows);
  const oddBefore = new Set(before.odd.map((o) => o.id));
  const gapBefore = new Set(before.gaps.map((g) => `${g.eventId}|${g.distance}|${g.volume}`));
  return {
    odd: after.odd.filter((o) => !oddBefore.has(o.id)),
    gaps: after.gaps.filter((g) => !gapBefore.has(`${g.eventId}|${g.distance}|${g.volume}`)),
  };
}
