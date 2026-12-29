import { costPerMetre, fuelSegments, fuelUse, type CategoryFilter, type MetricVehicle } from "./metrics";

const ALL = { from: null, to: null };

/** What a trip estimate needs from a car's history. Null where the history can't say yet. */
export type TripCar = {
  /** Millilitres per metre, over every full tank. */
  use: number | null;
  /** Thousandths per millilitre, at the newest fill-up. */
  price: number | null;
  /** Thousandths per metre for everything but fuel that counts toward cost per mile. */
  other: number | null;
};

export function tripCar(v: MetricVehicle, filter: CategoryFilter): TripCar {
  const average = fuelUse(fuelSegments(v), ALL);
  const fills = v.events
    .map((e) => ({ date: e.date, odometer: e.odometer ?? 0, volume: e.fuel?.volume ?? 0, cost: e.items.reduce((n, i) => n + i.cost, 0) }))
    .filter((e) => e.volume > 0 && e.cost > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer);
  const last = fills.at(-1);
  return {
    use: average && average.volume / average.distance,
    price: last ? last.cost / last.volume : null,
    other: costPerMetre(v, ALL, new Set([...filter].filter((c) => c !== "fuel"))),
  };
}

/** Metres in, millilitres and money thousandths out. Null when there's no fuel economy or no price to go on. */
export function tripCost(car: TripCar, distance: number, price = car.price) {
  if (!car.use || !price) return null;
  const volume = car.use * distance;
  const fuel = volume * price;
  return { volume, fuel, price, all: car.other && car.other > 0 ? fuel + car.other * distance : null };
}
