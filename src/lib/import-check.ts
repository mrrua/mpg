import { agreeing, fuelSegments, odometerConflict, type FuelSegment, type MetricEvent, type OddReading, type Point, type Reading } from "./metrics";

export type Entry = Pick<MetricEvent, "id" | "date" | "odometer" | "fuel">;
export type ImportCheck = { odd: OddReading[]; gaps: FuelSegment[] };

/** About 150 MPG, in metres per millilitre. Past this, fuel is missing whatever the vehicle. */
const IMPOSSIBLE = 63.8;
/** One missing fill-up roughly doubles a tank's MPG. Town and highway driving differ by less than this. */
const SUSPICIOUS = 1.75;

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
