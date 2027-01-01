import { expect, test } from "vitest";
import { entryWarnings, type Checked } from "@/lib/entry-check";
import { DEFAULT_PREFS } from "@/lib/units";

const fill = (id: string, date: string, miles: number, gallons = 10, dollars = 30, o: { partial?: boolean; missed?: boolean } = {}): Checked => ({
  id, date, odometer: Math.round(miles * 1609.344), cost: dollars * 1000, fuel: { volume: Math.round(gallons * 3785.41), fullTank: !o.partial, missedPrevious: !!o.missed },
});
const start = { date: "2026-01-01", odometer: Math.round(50_000 * 1609.344) };
const logged = [1, 2, 3, 4, 5, 6].map((i) => fill(`f${i}`, `2026-01-${String(i * 4).padStart(2, "0")}`, 50_000 + i * 300));
const check = (e: Checked, others = logged) => entryWarnings(start, others, e, "2026-02-01", DEFAULT_PREFS);

test("an ordinary entry passes, and so does a marked gap", () => {
  expect(check(fill("new", "2026-01-28", 52_100))).toEqual([]);
  expect(check(fill("new", "2026-01-28", 52_040, 6, 18, { partial: true }))).toEqual([]);
  expect(check(fill("new", "2026-01-28", 52_500, 10, 30, { missed: true }))).toEqual([]);
  expect(check(fill("new", "2026-01-28", 50_300), [])).toEqual([]);
  // Tomorrow, where the person is, can come before the server's.
  expect(check({ id: "new", date: "2026-02-02", odometer: null, fuel: null, cost: 1 })).toEqual([]);
});

test("slips are caught", () => {
  expect(check({ id: "new", date: "2062-01-28", odometer: null, fuel: null, cost: 1 })).toEqual(["Jan 28, 2062 hasn’t happened yet. Check the date."]);
  expect(check(fill("new", "2026-01-28", 52_400))).toEqual([expect.stringMatching(/^600 mi on 10 gal is 60\.0 MPG, .*missed logging/)]);
  expect(check(fill("new", "2026-01-28", 5_210))).toEqual([expect.stringMatching(/doesn’t fit with 51,800 mi/)]);
  expect(check(fill("new", "2026-01-28", 51_900))).toEqual([expect.stringMatching(/10\.0 MPG, which is much less/)]);
  expect(check(fill("new", "2026-01-28", 52_100, 10, 300))).toEqual([expect.stringMatching(/^\$30\.00\/gal is a long way from the \$3\.00\/gal paid on Jan 24/)]);
  expect(check({ id: "new", date: "2026-01-25", odometer: 520_000 * 1609, fuel: null, cost: 1 })).toEqual([expect.stringMatching(/more than on Jan 24/)]);
  expect(check(fill("new", "2026-01-02", 92_000, 1, 3), [])).toHaveLength(1);
});

test("changing only the notes of an unusual entry doesn't ask again", () => {
  const odd = fill("odd", "2026-01-28", 52_400);
  expect(check({ ...odd, odometer: odd.odometer! + 50 }, [...logged, odd])).toEqual([]);
  expect(check({ ...odd, odometer: odd.odometer! + 50_000 }, [...logged, odd])).toHaveLength(1);
});
