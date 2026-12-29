import { expect, test } from "vitest";
import { addDays, type MetricEvent } from "@/lib/metrics";
import { nextPage } from "@/lib/next-page";
import { notesFor } from "@/lib/notes";
import { fuelFrom, keepBasis, yearlyDistance, yearsAhead } from "@/lib/replace";
import { DEFAULT_PREFS, efficiencyValue, toMetres, toMilli, toMillilitres } from "@/lib/units";

const cats = [{ id: "fuel", name: "Fuel" }, { id: "insurance", name: "Insurance" }];
const all = new Set(["fuel", "insurance"]);
type Fill = { mpg?: number; price?: number; vendor?: string };
/** A full tank every ten days, 300 miles apart, ending on 2026-06-30. */
function car(fills: Fill[], bills: { date: string; cost: number }[] = []) {
  const start = addDays("2026-06-30", -10 * fills.length);
  const events: (MetricEvent & { vendor: string | null })[] = fills.map(({ mpg = 30, price = 3, vendor }, i) => ({
    id: `f${i}`, date: addDays(start, 10 * (i + 1)), odometer: toMetres(300 * (i + 1), "mi"), vendor: vendor ?? null,
    fuel: { volume: toMillilitres(300 / mpg, "gal_us"), fullTank: true, missedPrevious: false },
    items: [{ categoryId: "fuel", cost: toMilli((300 / mpg) * price), credit: false }],
  }));
  bills.forEach((b, i) => events.push({ id: `b${i}`, date: b.date, odometer: null, vendor: null, fuel: null, items: [{ categoryId: "insurance", cost: toMilli(b.cost), credit: false }] }));
  return { metric: { startDate: start, startOdometer: 0, events }, events };
}
const notes = (c: ReturnType<typeof car>, today = "2026-07-01") => notesFor(c, all, cats, DEFAULT_PREFS, today);
const many = (n: number, f: Fill = {}) => Array.from({ length: n }, () => f);

test("a steady car has nothing to report", () => {
  expect(notes(car(many(12)))).toEqual([]);
  expect(notes(car(many(90)))).toEqual([]);
  expect(notes(car([]))).toEqual([]);
});

test("fuel economy dropping, against the tanks before it", () => {
  const [n] = notes(car([...many(9), ...many(3, { mpg: 25 })]));
  expect(n).toMatchObject({ key: "economy", title: "Fuel economy is worse than usual" });
  expect(n.text).toMatch(/^The last 3 tanks averaged 25\.0 MPG, against 30\.0 MPG over the 8 before\. Cold weather/);
  expect(notes(car([...many(9), ...many(3, { mpg: 36 })]))[0]).toMatchObject({ title: "Fuel economy is better than usual", text: expect.not.stringMatching(/Cold/) });
  // Too little before it, too small a change, or too long ago.
  expect(notes(car([...many(4), ...many(3, { mpg: 25 })]))).toEqual([]);
  expect(notes(car([...many(9), ...many(3, { mpg: 28.5 })]))).toEqual([]);
  expect(notes(car([...many(9), ...many(3, { mpg: 25 })]), "2026-12-31").some((x) => x.key === "economy")).toBe(false);
});

test("a yearly dip isn't news, but a drop from last year is", () => {
  const winter = many(12, { mpg: 25 });
  expect(notes(car([...many(30), ...winter, ...many(28), ...many(3, { mpg: 25 })])).some((x) => x.key === "economy")).toBe(false);
  expect(notes(car([...many(70), ...many(3, { mpg: 25 })]))[0].title).toBe("Fuel economy is worse than this time last year");
});

test("a long gap since the last fill-up", () => {
  expect(notes(car(many(8)), "2026-08-10")[0]).toMatchObject({ key: "quiet", text: expect.stringMatching(/41 days ago, and it’s usually about every 10\./) });
  expect(notes(car(many(8)), "2026-07-15")).toEqual([]);
  expect(notes(car(many(8)), "2027-03-01")).toEqual([]);
});

test("cost per mile against the year before", () => {
  const n = notes(car(many(74), [{ date: "2025-01-05", cost: 500 }, { date: "2026-01-05", cost: 1500 }])).find((x) => x.key === "yearly")!;
  expect(n.title).toBe("Each mile costs more than a year ago");
  expect(n.text).toMatch(/up from .* Insurance rose the most\.$/);
  expect(notes(car(many(60), [{ date: "2026-01-05", cost: 1500 }])).some((x) => x.key === "yearly")).toBe(false);
});

test("the cheapest regular station", () => {
  const mix = (cheap: number) => Array.from({ length: 10 }, (_, i) => (i % 2 ? { vendor: "Shell", price: 3.5 } : { vendor: i ? "costco " : "Costco", price: cheap }));
  expect(notes(car(mix(3)))[0]).toMatchObject({ key: "station", text: "It averaged $3.00/gal over the last year, against $3.50 at Shell." });
  expect(notes(car(mix(3.45)))).toEqual([]);
});

test("keep or replace", () => {
  const c = car(many(40), [{ date: "2026-01-05", cost: 1000 }]);
  // 300 miles every 10 days.
  expect(yearlyDistance(c.metric)! / toMetres(10950, "mi")).toBeCloseTo(1, 3);
  expect(yearlyDistance(car(many(5)).metric)).toBeNull();
  expect(keepBasis(c.metric, new Set(["fuel"])).other).toBeNull();
  expect(fuelFrom(30, DEFAULT_PREFS)).toBeCloseTo(keepBasis(c.metric, all).use!, 4);
  for (const p of [DEFAULT_PREFS, { ...DEFAULT_PREFS, distanceUnit: "km", volumeUnit: "l" } as const]) expect(efficiencyValue(1, fuelFrom(7.4, p), p)).toBeCloseTo(7.4, 5);
  expect(yearsAhead({ worthNow: 100, worthLater: 40, use: 0.1, other: 5 }, 2, 50, 3)).toEqual({ value: 60, fuel: 30, other: 15, total: 105 });
});

test("only invites are followed after logging in", () => {
  const ok = `/invite/${"a".repeat(32)}`;
  expect(nextPage(ok)).toBe(ok);
  for (const bad of ["https://evil.example", "//evil.example", "/garage", `${ok}/../../x`, `/invite/${"a".repeat(32)}?x=//evil`, undefined, [ok]]) expect(nextPage(bad)).toBeUndefined();
});
