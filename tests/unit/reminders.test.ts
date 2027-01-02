import { expect, test } from "vitest";
import { addMonths, calendarFile, drivingRate, lastMatch, reminderState, reminderText, type Reminder } from "@/lib/reminders";
import { readings } from "@/lib/metrics";
import { tripCar, tripCost } from "@/lib/trip";
import { DEFAULT_PREFS, toMetres } from "@/lib/units";

const mi = (n: number) => toMetres(n, "mi");
const entry = (date: string, odometer: number | null, description: string | null = null) => ({
  id: date, date, odometer: odometer === null ? null : mi(odometer), fuel: null, items: [{ description, categoryId: "maintenance", cost: 0, credit: false }],
});
const oil: Reminder = { id: "r1", name: "Oil change", everyDistance: mi(5000), everyMonths: null, lastDate: null, lastOdometer: null, createdOn: "2026-01-01" };
// 1,000 miles every 30 days.
const events = [entry("2026-01-31", 11000, "Oil and filter change"), entry("2026-03-02", 12000), entry("2026-04-01", 13000)];
const car = { startDate: "2026-01-01", startOdometer: mi(10000), events };
const state = (r: Partial<Reminder>, today: string, list = events) => reminderState({ ...oil, ...r }, { ...car, events: list }, list, today);
const text = (...a: Parameters<typeof state>) => reminderText(state(...a), DEFAULT_PREFS);

test("finds the last time by the words in the description", () => {
  expect(lastMatch({ name: "oil CHANGE" }, events)).toMatchObject({ date: "2026-01-31" });
  expect(lastMatch({ name: "Oil" }, [entry("2026-01-01", 1, "Foil wrap")])).toBeNull();
  expect(lastMatch({ name: "  " }, events)).toBeNull();
});

test("months keep the day, or stop at the month's end", () => {
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2026-08-15", 6)).toBe("2027-02-15");
});

test("estimates the date from recent driving", () => {
  // Due at 16,000. 13,000 on Apr 1, about 100 miles every 3 days.
  expect(text({}, "2026-04-01")).toBe("Due in about 3,000 mi, around Jun 30, 2026");
  expect(text({}, "2026-05-01")).toBe("Due in about 2,000 mi, around Jun 30, 2026");
  expect(state({}, "2026-05-01").state).toBe("later");
  expect(state({}, "2026-06-10").state).toBe("soon");
  // Past the estimate, but nothing written down says so yet.
  const s = state({}, "2026-06-30");
  expect([s.state, reminderText(s, DEFAULT_PREFS)]).toEqual(["soon", "Due about now, at 16,000 mi"]);
});

test("says nothing about dates when the readings can't support one", () => {
  expect(text({}, "2026-09-01")).toBe("Due at 16,000 mi");
  expect(drivingRate(readings({ ...car, events: [entry("2026-01-05", 10500)] }), "2026-01-06")).toBeNull();
  expect(drivingRate(readings({ ...car, events: [] }), "2026-01-06")).toBeNull();
});

test("overdue by distance or by time, whichever comes first", () => {
  const far = [...events, entry("2026-06-20", 16300)];
  expect([state({}, "2026-06-20", far).state, text({}, "2026-06-20", far)]).toEqual(["over", "Overdue by 300 mi"]);
  expect(text({ everyMonths: 3 }, "2026-04-02")).toBe("Due Apr 30, 2026, or at 16,000 mi if that’s sooner");
  expect(text({ everyMonths: 3 }, "2026-05-02")).toBe("Was due Apr 30, 2026");
  expect(state({ everyMonths: 3 }, "2026-05-02").state).toBe("over");
  expect(text({ everyMonths: 12 }, "2026-04-01")).toMatch(/around Jun 30/);
  expect(text({ everyDistance: null, everyMonths: 12 }, "2026-04-01")).toBe("Due Jan 31, 2027");
});

test("counts from what was typed in when it's newer, or from the start", () => {
  expect(state({ lastDate: "2026-03-02", lastOdometer: null }, "2026-04-01")).toMatchObject({ last: { date: "2026-03-02", odometer: mi(12000), logged: false } });
  expect(state({ lastDate: "2026-01-10" }, "2026-04-01").last).toMatchObject({ date: "2026-01-31", logged: true });
  expect(state({ name: "Belt" }, "2026-04-01").last).toMatchObject({ date: "2026-01-01", odometer: mi(10000) });
});

test("calendar file", () => {
  const now = new Date("2026-04-01T12:00:00.000Z");
  const file = calendarFile(state({ name: "Oil change" }, "2026-04-01"), "Mum’s car; the long-named, much-loved family estate wagon", DEFAULT_PREFS, now)!;
  expect(file).toContain("DTSTART;VALUE=DATE:20260630\r\nDTEND;VALUE=DATE:20260701\r\n");
  expect(file).toContain("DTSTAMP:20260401T120000Z");
  expect(file.replaceAll("\r\n ", "")).toContain("SUMMARY:Oil change: Mum’s car\\; the long-named\\, much-loved family estate wagon");
  for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(calendarFile(state({}, "2026-09-01"), "Car", DEFAULT_PREFS, now)).toBeNull();
});

test("trip cost", () => {
  const fill = (date: string, odometer: number, volume: number, cost: number) => ({ id: date, date, odometer, fuel: { volume, fullTank: true, missedPrevious: false }, items: [{ categoryId: "fuel", cost, credit: false }] });
  const v = { startDate: "2026-01-01", startOdometer: 0, events: [
    fill("2026-02-01", 1000, 100, 300), fill("2026-01-01", 0, 50, 100),
    { id: "s", date: "2026-01-15", odometer: null, fuel: null, items: [{ categoryId: "tires", cost: 500, credit: false }, { categoryId: "purchase", cost: 9999, credit: false }] },
  ] };
  const c = tripCar(v, new Set(["fuel", "tires"]));
  expect(c).toEqual({ use: 0.1, price: 3, other: 0.5 });
  expect(tripCost(c, 200)).toEqual({ volume: 20, fuel: 60, price: 3, all: 160 });
  expect(tripCost(c, 200, 4)).toMatchObject({ fuel: 80, all: 180 });
  expect(tripCost(tripCar({ ...v, events: v.events.slice(0, 1) }, new Set()), 200)).toBeNull();
});
