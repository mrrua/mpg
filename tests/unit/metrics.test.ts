import { describe, expect, test } from "vitest";
import {
  costIn, costPerMetre, distanceIn, fuelSegments, fuelUse, monthsIn, oddReadings, odometerConflict, openTank, readings,
  runningCostPerMetre, spendByMonth, type MetricEvent, type MetricVehicle,
} from "@/lib/metrics";

let n = 0;
const fuel = (date: string, odometer: number, volume: number, cost: number, o: { partial?: boolean; missed?: boolean } = {}): MetricEvent => ({
  id: `e${n++}`, date, odometer,
  fuel: { volume, fullTank: !o.partial, missedPrevious: !!o.missed },
  items: [{ categoryId: "fuel", cost, credit: false }],
});
const other = (date: string, categoryId: string, cost: number, odometer: number | null = null): MetricEvent => ({
  id: `e${n++}`, date, odometer, fuel: null, items: [{ categoryId, cost, credit: categoryId === "sale" }],
});
const car = (events: MetricEvent[], startDate = "2026-01-01", startOdometer = 1000): MetricVehicle => ({ startDate, startOdometer, events });
const all = { from: null, to: null };
const set = (...ids: string[]) => new Set(ids);

describe("open tank", () => {
  test("starts at the last full tank and adds partial fills since", () => {
    expect(openTank(car([]))).toBeNull();
    expect(openTank(car([fuel("2026-01-05", 1000, 10, 40), fuel("2026-01-09", 1100, 4, 15, { partial: true })])))
      .toEqual({ date: "2026-01-09", odometer: 1000, volume: 4, cost: 15 });
    expect(openTank(car([fuel("2026-01-05", 1000, 10, 40), fuel("2026-01-09", 1100, 4, 15, { partial: true, missed: true })]))).toBeNull();
  });
});

describe("fuel use", () => {
  test("needs two full tanks", () => {
    expect(fuelSegments(car([fuel("2026-01-05", 1300, 10, 40)]))).toEqual([]);
    expect(fuelUse([], all)).toBeNull();
  });
  test("adds partial fills to the next full tank", () => {
    const s = fuelSegments(car([fuel("2026-01-05", 1000, 10, 1), fuel("2026-01-10", 1100, 4, 1, { partial: true }), fuel("2026-01-15", 1300, 6, 1)]));
    expect(s).toMatchObject([{ date: "2026-01-15", distance: 300, volume: 10 }]);
  });
  test("ignores fuel bought before the first full tank", () => {
    const s = fuelSegments(car([fuel("2026-01-02", 1000, 5, 1, { partial: true }), fuel("2026-01-05", 1100, 10, 1), fuel("2026-01-10", 1400, 10, 1)]));
    expect(s).toMatchObject([{ distance: 300, volume: 10 }]);
  });
  test("a missed fill-up skips that stretch and carries on after it", () => {
    const s = fuelSegments(car([fuel("2026-01-01", 1000, 10, 1), fuel("2026-01-10", 1900, 10, 1, { missed: true }), fuel("2026-01-20", 2200, 10, 1)]));
    expect(s).toMatchObject([{ date: "2026-01-20", distance: 300, volume: 10 }]);
  });
  test("a missed fill-up noted on a partial fill waits for the next full tank", () => {
    const s = fuelSegments(car([
      fuel("2026-01-01", 1000, 10, 1), fuel("2026-01-10", 1900, 3, 1, { missed: true, partial: true }),
      fuel("2026-01-12", 2000, 8, 1), fuel("2026-01-20", 2300, 10, 1),
    ]));
    expect(s).toMatchObject([{ date: "2026-01-20", distance: 300, volume: 10 }]);
  });
  test("averages by total distance and volume, not by averaging the averages", () => {
    const s = fuelSegments(car([fuel("2026-01-01", 1000, 1, 1), fuel("2026-01-10", 1100, 10, 1), fuel("2026-01-20", 1500, 10, 1)]));
    expect(fuelUse(s, all)).toEqual({ distance: 500, volume: 20 });
    expect(fuelUse(s, { from: "2026-01-15", to: null })).toEqual({ distance: 400, volume: 10 });
  });
});

describe("distance and cost", () => {
  const v = car([other("2026-01-11", "repair", 500, 2000), other("2026-01-21", "insurance", 300), other("2026-01-31", "purchase", 9000, 3000)]);
  test("whole history", () => expect(distanceIn(v, all)).toBe(2000));
  test("estimates readings at the range edges", () => {
    expect(distanceIn(v, { from: "2026-01-06", to: null })).toBe(1500);
    expect(distanceIn(v, { from: "2026-01-11", to: "2026-01-20" })).toBe(500);
  });
  test("neighbouring ranges add up to the whole", () => {
    const a = distanceIn(v, { from: null, to: "2026-01-15" });
    const b = distanceIn(v, { from: "2026-01-16", to: null });
    expect(a + b).toBeCloseTo(2000);
  });
  test("no distance outside the readings", () => {
    expect(distanceIn(v, { from: "2027-01-01", to: null })).toBe(0);
    expect(costPerMetre(v, { from: "2027-01-01", to: null }, set("repair"))).toBeNull();
  });
  test("both range ends are inclusive", () => expect(costIn(v, { from: "2026-01-11", to: "2026-01-21" }, set("repair", "insurance"))).toBe(800));
  test("only chosen categories count", () => {
    expect(costPerMetre(v, all, set("repair", "insurance"))).toBe(0.4);
    expect(costPerMetre(v, all, set("repair"))).toBe(0.25);
  });
  test("a sale is money back", () => {
    expect(costIn(car([other("2026-01-02", "purchase", 9000), other("2026-01-03", "sale", 7000)]), all, set("purchase", "sale"))).toBe(2000);
  });
});

test("a reading that goes backwards is left out", () => {
  expect(readings(car([other("2026-01-05", "other", 0, 2000), other("2026-01-06", "other", 0, 200), other("2026-01-07", "other", 0, 2100)])).map((r) => r.odometer))
    .toEqual([1000, 2000, 2100]);
});

test("odometer conflicts look both ways", () => {
  const list = readings(car([other("2026-01-10", "other", 0, 2000), other("2026-01-20", "other", 0, 3000)]));
  expect(odometerConflict(list, "2026-01-15", 1900)?.odometer).toBe(2000);
  expect(odometerConflict(list, "2026-01-15", 3100)?.odometer).toBe(3000);
  expect(odometerConflict(list, "2026-01-15", 2500)).toBeNull();
});

test("monthly series", () => {
  const v = car([other("2026-01-31", "repair", 100, 1100), other("2026-03-31", "repair", 200, 1300)]);
  const months = monthsIn([v], all);
  expect(months).toEqual(["2026-01", "2026-02", "2026-03"]);
  const r = runningCostPerMetre(v, all, set("repair"), months);
  expect(r[2]).toBe(1);
  expect(spendByMonth([v], all, set("repair"), months).map((m) => m.get("repair") ?? 0)).toEqual([100, 0, 200]);
});

test("an entry dated thousands of years out doesn't stretch the months", () => {
  const e = (id: string, date: string) => ({ id, date, odometer: null, fuel: null, items: [] });
  const v = { startDate: "2026-01-01", startOdometer: 0, events: [e("a", "2026-03-05"), e("b", "9999-12-31"), e("c", "0100-01-01")] };
  expect(monthsIn([v], { from: null, to: null })).toEqual(["2026-01", "2026-02", "2026-03"]);
});

test("one reading typed too high costs its own tanks and nothing else", () => {
  const km = (id: string, date: string, odometer: number) => ({ id, date, odometer: odometer * 1000, fuel: { volume: 40_000, fullTank: true, missedPrevious: false }, items: [] });
  const fills = [km("a", "2026-01-05", 10_500), km("b", "2026-01-10", 110_000), km("c", "2026-01-15", 11_500), km("d", "2026-01-20", 12_000)];
  const v = { startDate: "2026-01-01", startOdometer: 10_000_000, events: fills };
  expect(distanceIn(v, { from: null, to: null })).toBe(2_000_000);
  expect(fuelSegments(v).map((s) => [s.eventId, s.distance])).toEqual([["d", 500_000]]);
  expect(oddReadings(v)).toEqual([{ id: "b", date: "2026-01-10", odometer: 110_000_000, near: { date: "2026-01-15", odometer: 11_500_000 } }]);
  expect(openTank({ ...v, events: fills.slice(0, 3) })?.odometer).toBe(11_500_000);
});

test("a starting odometer above everything logged is the one left out", () => {
  const e = (id: string, date: string, odometer: number) => ({ id, date, odometer, fuel: null, items: [] });
  const v = { startDate: "2026-01-01", startOdometer: 90_000, events: [e("a", "2026-01-05", 10_000), e("b", "2026-01-10", 11_000)] };
  expect(distanceIn(v, { from: null, to: null })).toBe(1000);
  expect(oddReadings(v).map((o) => o.id)).toEqual(["start"]);
});
