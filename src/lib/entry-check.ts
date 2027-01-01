import { checkImport, type Entry } from "./import-check";
import { addDays, fuelSegments, odometerConflict, readings, type Reading } from "./metrics";
import { formatDate, formatDistance, formatEfficiency, formatVolume, fromMilli, toMillilitres, volumeShort, type Prefs } from "./units";

/** `cost` is the whole entry, in thousandths. */
export type Checked = Entry & { cost: number };

/** More than anyone drives in a day, in metres: 1,000 miles. */
const FAR = 1_609_344;
/** About 2 MPG, in metres per millilitre. */
const HOPELESS = 0.85;
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

export const fuelPrice = (milliPerMl: number, p: Prefs) =>
  `${new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).format(fromMilli(milliPerMl * toMillilitres(1, p.volumeUnit)))}/${volumeShort(p.volumeUnit)}`;

/** The same numbers as before, give or take the rounding from showing them in the person's units. */
const same = (a: Checked, b: Checked) =>
  a.date === b.date && (a.odometer === null) === (b.odometer === null) && Math.abs((a.odometer ?? 0) - (b.odometer ?? 0)) < 200
  && Math.abs((a.fuel?.volume ?? 0) - (b.fuel?.volume ?? 0)) < 10 && Math.abs(a.cost - b.cost) < 10
  && a.fuel?.fullTank === b.fuel?.fullTank && a.fuel?.missedPrevious === b.fuel?.missedPrevious;

/** What looks like a slip in an entry about to be saved. `others` may hold its earlier version, which is left out of the comparison. */
export function entryWarnings(start: Reading, others: Checked[], entry: Checked, today: string, p: Prefs): string[] {
  const old = others.find((o) => o.id === entry.id);
  if (old && same(old, entry)) return [];
  const rest = others.filter((o) => o !== old);
  const out: string[] = [];
  // A day's grace, since the server's clock may be behind the person's.
  if (entry.date > addDays(today, 1)) out.push(`${formatDate(entry.date)} hasn’t happened yet. Check the date.`);

  const metric = (list: Checked[]) => ({ startDate: start.date, startOdometer: start.odometer, events: list.map((e) => ({ ...e, items: [] })) });
  if (entry.odometer !== null) {
    const list = readings(metric(rest));
    const clash = odometerConflict(list, entry.date, entry.odometer);
    const before = list.filter((r) => r.date <= entry.date).at(-1);
    const gap = checkImport(start, rest, [entry]).gaps[0];
    const tank = fuelSegments(metric([...rest, entry])).find((t) => t.eventId === entry.id);
    const rates = fuelSegments(metric(rest)).map((t) => t.distance / t.volume).sort((a, b) => a - b);
    const usual = rates.length > 3 ? rates[Math.floor((rates.length - 1) / 2)] : 0;
    const says = (t: { distance: number; volume: number }) => `${formatDistance(t.distance, p)} on ${formatVolume(t.volume, p)} is ${formatEfficiency(t.distance, t.volume, p)}`;
    if (clash) out.push(`This reading doesn’t fit with ${formatDistance(clash.odometer, p)} on ${formatDate(clash.date)}. Check the odometer and date.`);
    else if (gap) {
      out.push(gap.eventId === entry.id
        ? `${says(gap)}, which is further than expected. Check the odometer and the amount. If you missed logging a fill-up, tick the box for that.`
        : `The tank you filled on ${formatDate(gap.date)} would then look wrong: ${says(gap)}. Check the odometer and the amount.`);
    } else if (before && entry.odometer - before.odometer > FAR * Math.max(1, days(before.date, entry.date)))
      out.push(`That’s ${formatDistance(entry.odometer - before.odometer, p)} more than on ${formatDate(before.date)}. Check the odometer and date.`);
    else if (tank && tank.distance / tank.volume < Math.max(HOPELESS, usual / 2)) out.push(`${says(tank)}, which is much less than expected. Check the odometer and the amount.`);
  }

  const price = (e: Checked) => e.cost / e.fuel!.volume;
  if (entry.fuel && entry.cost > 0) {
    const near = rest.filter((o) => o.fuel && o.fuel.volume > 0 && o.cost > 0).sort((a, b) => Math.abs(days(a.date, entry.date)) - Math.abs(days(b.date, entry.date)))[0];
    const ratio = near ? price(entry) / price(near) : 1;
    if (ratio > 2 || ratio < 0.5) out.push(`${fuelPrice(price(entry), p)} is a long way from the ${fuelPrice(price(near), p)} paid on ${formatDate(near.date)}. Check the amount and the total.`);
  }
  return out;
}
