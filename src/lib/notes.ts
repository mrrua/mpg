import { addDays, costIn, distanceIn, fuelSegments, fuelUse, readings, spendByCategory, type CategoryFilter, type FuelSegment, type MetricVehicle } from "./metrics";
import { costPerDistance, distanceWord, formatEfficiency, formatUnitPrice, fromMilli, toMillilitres, volumeShort, type Prefs } from "./units";

export type Note = { key: string; title: string; text: string };
type Car = {
  metric: MetricVehicle;
  events: { date: string; vendor: string | null; fuel: { volume: number } | null; items: { cost: number }[] }[];
};

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
const sum = (list: FuelSegment[]) => fuelUse(list, { from: null, to: null })!;

/** Things that changed, most pressing first. Each needs enough history to be more than chance, or it isn't mentioned. */
export function notesFor(v: Car, filter: CategoryFilter, cats: { id: string; name: string }[], p: Prefs, today: string): Note[] {
  return [economy(v, p, today), quiet(v, today), yearly(v, filter, cats, p, today), station(v, p, today)].filter((n) => n !== null);
}

/** The last three tanks against the same time last year, or else the ten before them. */
function economy(v: Car, p: Prefs, today: string): Note | null {
  const tanks = fuelSegments(v.metric);
  const recent = tanks.slice(-3);
  if (recent.length < 3 || days(recent[2].date, today) > 60) return null;
  const earlier = tanks.slice(0, -3);
  const [from, to] = [addDays(recent[0].date, -365 - 30), addDays(recent[2].date, -365 + 30)];
  const lastYear = earlier.filter((t) => t.date >= from && t.date <= to);
  const seasonal = lastYear.length >= 3;
  const base = seasonal ? lastYear : earlier.slice(-10);
  if (!seasonal && base.length < 5) return null;
  const [now, then] = [sum(recent), sum(base)];
  const change = now.distance / now.volume / (then.distance / then.volume) - 1;
  if (Math.abs(change) < 0.08) return null;
  const down = change < 0;
  const advice = !down ? "" : seasonal
    ? " Low tires, more short trips or an engine problem can do this."
    : " Cold weather and short trips can do this, and so can low tires or an engine problem.";
  return {
    key: "economy",
    title: `Fuel economy is ${down ? "worse" : "better"} than ${seasonal ? "this time last year" : "usual"}`,
    text: `The last 3 tanks averaged ${formatEfficiency(now.distance, now.volume, p)}, against ${formatEfficiency(then.distance, then.volume, p)} ${seasonal ? "a year ago" : `over the ${base.length} before`}.${advice}`,
  };
}

/** A much longer gap than usual since the last fill-up, which often means one wasn't logged. */
function quiet(v: Car, today: string): Note | null {
  const fills = [...new Set(v.events.filter((e) => e.fuel).map((e) => e.date))].sort().slice(-9);
  if (fills.length < 5) return null;
  const gaps = fills.slice(1).map((d, i) => days(fills[i], d)).sort((a, b) => a - b);
  const usual = gaps[Math.floor(gaps.length / 2)];
  const since = Math.floor(days(fills.at(-1)!, today));
  // After half a year the car is more likely parked than forgotten.
  if (since < 21 || since < usual * 3 || since > 180) return null;
  return { key: "quiet", title: "No fill-up logged lately", text: `The last one was ${since} days ago, and it’s usually about every ${Math.round(usual)}. If you missed one, tick “I missed logging a fill-up” next time.` };
}

/** The last twelve months against the twelve before. */
function yearly(v: Car, filter: CategoryFilter, cats: { id: string; name: string }[], p: Prefs, today: string): Note | null {
  const list = readings(v.metric);
  const end = list.at(-1)!.date;
  if (days(end, today) > 90 || days(list[0].date, end) < 730) return null;
  const now = { from: addDays(end, -364), to: end };
  const then = { from: addDays(end, -729), to: addDays(end, -365) };
  const [d1, d0] = [distanceIn(v.metric, now, list), distanceIn(v.metric, then, list)];
  const [c1, c0] = [costIn(v.metric, now, filter), costIn(v.metric, then, filter)];
  if (d1 <= 0 || d0 <= 0 || c0 <= 0 || c1 <= 0) return null;
  const change = c1 / d1 / (c0 / d0) - 1;
  if (Math.abs(change) < 0.1) return null;
  const [s1, s0] = [spendByCategory([v.metric], now, filter), spendByCategory([v.metric], then, filter)];
  const moved = cats
    .map((c) => ({ name: c.name, by: ((s1.get(c.id) ?? 0) / d1 - (s0.get(c.id) ?? 0) / d0) * Math.sign(change) }))
    .sort((a, b) => b.by - a.by)[0];
  const each = (c: number, d: number) => formatUnitPrice(costPerDistance(c / d, p.distanceUnit), p);
  const up = change > 0;
  return {
    key: "yearly",
    title: `Each ${distanceWord(p.distanceUnit)} costs ${up ? "more" : "less"} than a year ago`,
    text: `${each(c1, d1)} over the last 12 months, ${up ? "up" : "down"} from ${each(c0, d0)}. ${moved.name} ${up ? "rose" : "fell"} the most.`,
  };
}

/** The station that's been cheapest over a year, when it's clearly cheaper. */
function station(v: Car, p: Prefs, today: string): Note | null {
  const from = addDays(today, -365);
  const fills = v.events.flatMap((e) => {
    const cost = e.items.reduce((n, i) => n + i.cost, 0);
    return e.fuel && e.date >= from && cost > 0 && e.vendor ? [{ name: e.vendor.trim(), cost, volume: e.fuel.volume }] : [];
  });
  const price = (l: typeof fills) => l.reduce((n, f) => n + f.cost, 0) / l.reduce((n, f) => n + f.volume, 0);
  const places = [...Map.groupBy(fills, (f) => f.name.toLowerCase()).values()].filter((l) => l.length >= 4).sort((a, b) => price(a) - price(b));
  if (places.length < 2) return null;
  const [best, others] = [places[0], places.slice(1).flat()];
  if (price(best) > price(others) * 0.97) return null;
  const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).format(fromMilli(n * toMillilitres(1, p.volumeUnit)));
  return {
    key: "station",
    title: `${best[0].name} has been your cheapest station`,
    text: `It averaged ${money(price(best))}/${volumeShort(p.volumeUnit)} over the last year, against ${money(price(others))} at ${places.length === 2 ? places[1][0].name : "your other regular stations"}.`,
  };
}

