import { addDays, costPerMetre, distanceIn, readings, type CategoryFilter, type MetricVehicle } from "./metrics";
import { efficiencyLabel, toMetres, toMillilitres, type Prefs } from "./units";
import { tripCar } from "./trip";

/** Metres a year, from the last twelve months of readings. Null with under two months to go on. */
export function yearlyDistance(v: MetricVehicle): number | null {
  const list = readings(v);
  const to = list.at(-1)!.date;
  const year = addDays(to, -365);
  const from = year > list[0].date ? year : list[0].date;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  const distance = distanceIn(v, { from, to: null }, list);
  return days >= 60 && distance > 0 ? (distance / days) * 365 : null;
}

/** What the history already knows about keeping this car. Fuel use is millilitres per metre, price thousandths per millilitre, other costs thousandths a year. */
export function keepBasis(v: MetricVehicle, filter: CategoryFilter) {
  const { use, price, other } = tripCar(v, filter);
  const yearly = yearlyDistance(v);
  return { use, price, yearly, other: yearly && other && other > 0 ? other * yearly : null };
}

/** Fuel use from a typed 32 MPG or 7.4 L/100 km. */
export function fuelFrom(value: number, p: Prefs): number {
  const [distance, volume] = [toMetres(1000, p.distanceUnit), toMillilitres(1000, p.volumeUnit)];
  return efficiencyLabel(p) === "L/100 km" ? (value * volume) / (100 * distance) : volume / (value * distance);
}

export type Option = { worthNow: number; worthLater: number; use: number; other: number };

/** Money going out over the years ahead. What a car is worth today counts either way: keeping it means not having that money. */
export function yearsAhead(o: Option, price: number, yearly: number, years: number) {
  const value = o.worthNow - o.worthLater;
  const fuel = o.use * yearly * price * years;
  const other = o.other * years;
  return { value, fuel, other, total: value + fuel + other };
}
