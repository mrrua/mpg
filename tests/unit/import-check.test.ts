import { expect, test } from "vitest";
import { checkImport, type Entry } from "@/lib/import-check";

// Miles and US gallons, stored as metres and millilitres.
const fill = (id: string, date: string, miles: number, gallons = 10, o: { partial?: boolean; missed?: boolean } = {}): Entry => ({
  id, date, odometer: miles * 1609.344, fuel: { volume: gallons * 3785.41, fullTank: !o.partial, missedPrevious: !!o.missed },
});
const start = { date: "2026-11-25", odometer: 50000 * 1609.344 };
const logged = [fill("a", "2026-12-01", 50300), fill("b", "2026-12-10", 50600)];
const ids = (r: ReturnType<typeof checkImport>) => ({ odd: r.odd.map((o) => o.id), gaps: r.gaps.map((g) => g.eventId) });

test("history that joins up needs no warning", () => {
  expect(ids(checkImport(start, logged, [fill("x", "2026-11-01", 49400), fill("y", "2026-11-20", 49700), fill("z", "2026-11-25", 50000)]))).toEqual({ odd: [], gaps: [] });
  expect(ids(checkImport(start, logged, []))).toEqual({ odd: [], gaps: [] });
});

test("a long gap is flagged on the fill-up after it, unless it's marked", () => {
  const old = [fill("x", "2026-01-01", 40000), fill("y", "2026-01-10", 40300)];
  expect(ids(checkImport(start, logged, old))).toEqual({ odd: [], gaps: ["a"] });
  expect(ids(checkImport(start, [fill("a", "2026-12-01", 50300, 10, { missed: true }), logged[1]], old))).toEqual({ odd: [], gaps: [] });
});

test("one missing fill-up is flagged against the vehicle's usual MPG", () => {
  const rows = [49000, 49300, 49600, 49900].map((m, i) => fill(`r${i}`, `2026-10-0${i + 1}`, m));
  expect(ids(checkImport(start, [], [...rows, fill("late", "2026-11-20", 50000 - 1, 10)])).gaps).toEqual([]);
  expect(ids(checkImport(start, [], [fill("first", "2026-09-01", 48300), ...rows])).gaps).toEqual(["r0"]);
});

test("a typo gets the blame, not the readings after it", () => {
  const rows = [fill("x", "2026-01-01", 49000), fill("typo", "2026-01-10", 493000), fill("y", "2026-01-20", 49600)];
  const r = checkImport(start, logged, rows);
  expect(r.odd.map((o) => o.id)).toEqual(["typo"]);
  expect(r.odd[0].near.date).toBe("2026-01-20");
  expect(r.gaps.map((g) => g.eventId)).not.toContain("typo");
  expect(r.gaps.map((g) => g.eventId)).not.toContain("y");
});

test("on a tie, what's already logged is believed", () => {
  expect(ids(checkImport(start, [], [fill("x", "2026-01-01", 60000)])).odd).toEqual(["x"]);
});

test("problems from before the import aren't blamed on it", () => {
  const messy = [...logged, fill("c", "2026-12-20", 58000)];
  expect(ids(checkImport(start, messy, [fill("x", "2026-11-28", 50100, 4)]))).toEqual({ odd: [], gaps: [] });
});

test("thousands of rows are quick", () => {
  const rows = Array.from({ length: 5000 }, (_, i) => fill(`r${i}`, new Date(Date.UTC(2010, 0, 1 + i)).toISOString().slice(0, 10), 100 + i * 9, 0.3));
  const t = performance.now();
  expect(checkImport(start, logged, rows).odd).toEqual([]);
  expect(performance.now() - t).toBeLessThan(1000);
});
