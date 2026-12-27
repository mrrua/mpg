import { expect, test } from "vitest";
import { duplicateKey, guessColumns, guessDateFormat, parseDate, parseNumber, parseRow, safeCell, type ParseOptions } from "@/lib/csv";
import { toMetres, toMillilitres } from "@/lib/units";

const o: ParseOptions = { dateFormat: "mdy", decimal: ".", distanceUnit: "mi", volumeUnit: "gal_us", fallbackCategory: "maintenance" };
const cats = [{ id: "fuel", name: "Fuel" }, { id: "maintenance", name: "Maintenance" }, { id: "tires", name: "Tires" }, { id: "insurance", name: "Insurance" }];

test("guesses columns", () => {
  expect(guessColumns(["Date", "Mileage", "Gallons", "Price/Gal", "Total Cost", "Station", "Notes"])).toEqual({
    date: "Date", odometer: "Mileage", volume: "Gallons", unitPrice: "Price/Gal", cost: "Total Cost", vendor: "Station", notes: "Notes",
  });
});

test("dates", () => {
  expect(parseDate("3/4/2026", "mdy")).toBe("2026-03-04");
  expect(parseDate("3/4/2026", "dmy")).toBe("2026-04-03");
  expect(parseDate("3/4/26", "mdy")).toBe("2026-03-04");
  expect(parseDate("2026-03-04 10:22", "mdy")).toBe("2026-03-04");
  expect(parseDate("2/30/2026", "mdy")).toBeNull();
  expect(parseDate("soon", "mdy")).toBeNull();
  expect(guessDateFormat(["1/2/2026", "13/2/2026"])).toBe("dmy");
  expect(guessDateFormat(["1/2/2026", "1/22/2026"])).toBe("mdy");
  expect(guessDateFormat(["2026-01-02"])).toBe("ymd");
});

test("numbers", () => {
  expect(parseNumber("$1,234.56", ".")).toBe(1234.56);
  expect(parseNumber("1.234,56 €", ",")).toBe(1234.56);
  expect(parseNumber("45,231 mi", ".")).toBe(45231);
  expect(parseNumber("-$5", ".")).toBe(-5);
  expect(parseNumber("($5.00)", ".")).toBe(-5);
  expect(parseNumber("", ".")).toBeNull();
  expect(parseNumber("abc", ".")).toBeNaN();
});

test("a fill-up row, with the cost worked out from the price", () => {
  const r = parseRow({ date: "1/5/2026", odometer: "45,231", volume: "10", unitPrice: "3.459", fullTank: "no" }, o, cats);
  expect(r).toMatchObject({ ok: true, row: { type: "fuel", categoryId: "fuel", cost: 34590, fullTank: false, odometer: toMetres(45231, "mi"), volume: toMillilitres(10, "gal_us") } });
});

test("other rows", () => {
  expect(parseRow({ date: "1/5/2026", cost: "600", category: "tires" }, o, cats)).toMatchObject({ ok: true, row: { type: "service", categoryId: "tires", odometer: null } });
  expect(parseRow({ date: "1/5/2026", cost: "90", category: "Insurance" }, o, cats)).toMatchObject({ ok: true, row: { type: "expense" } });
  expect(parseRow({ date: "1/5/2026", cost: "40", category: "Oil change" }, o, cats)).toMatchObject({ ok: true, row: { categoryId: "maintenance", description: "Oil change" } });
});

test("rows that can't be used say why", () => {
  const err = (raw: object) => { const r = parseRow(raw, o, cats); return r.ok ? null : r.error; };
  expect(err({ cost: "5" })).toBe("No date");
  expect(err({ date: "13/40/2026", cost: "5" })).toMatch(/Can't read the date/);
  expect(err({ date: "1/5/2026" })).toBe("No cost");
  expect(err({ date: "1/5/2026", volume: "10", cost: "30" })).toMatch(/odometer/);
  expect(err({ date: "1/5/2026", cost: "-3" })).toMatch(/negative/);
});

test("duplicates and formula cells", () => {
  expect(duplicateKey({ date: "2026-01-01", odometer: 1000, cost: 500 })).toBe(duplicateKey({ date: "2026-01-01", odometer: 1001, cost: 501 }));
  expect(safeCell("=HYPERLINK()")).toBe("'=HYPERLINK()");
  expect(safeCell("Shell")).toBe("Shell");
});

test("recognizes the app's own export", () => {
  expect(guessColumns(["Date", "Vehicle", "Odometer (mi)", "Category", "Description", "Fuel amount (gal)", "Price per gal", "Total cost (USD)", "Full tank", "Missed fill-up", "Vendor", "Notes"])).toEqual({
    date: "Date", odometer: "Odometer (mi)", category: "Category", description: "Description", volume: "Fuel amount (gal)", unitPrice: "Price per gal",
    cost: "Total cost (USD)", fullTank: "Full tank", missedPrevious: "Missed fill-up", vendor: "Vendor", notes: "Notes",
  });
});
