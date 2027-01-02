import { expect, test } from "vitest";
import { duplicateKey, exampleFile, exampleKeys, guessDateFormat, guessDecimal, isLogged, loggedKeys, parseDate, parseNumber, parseRow, readLayout, safeCell, toVisits, unguard, type ParseOptions } from "@/lib/csv";
import { toMetres, toMillilitres } from "@/lib/units";

const o: ParseOptions = { dateFormat: "mdy", decimal: ".", distanceUnit: "mi", volumeUnit: "gal_us" };
const cats = [{ id: "fuel", name: "Fuel" }, { id: "maintenance", name: "Maintenance" }, { id: "tires", name: "Tires" }, { id: "insurance", name: "Insurance" }];

const us = { distanceUnit: "mi", volumeUnit: "gal_us" } as const;
const metric = { distanceUnit: "km", volumeUnit: "l" } as const;

test("reads the layout and units from the headings", () => {
  expect(readLayout(["Date", "odometer (KM)", "Category", "Fuel amount (L)", "Total cost", "Driver"], us)).toEqual({
    ok: true, distanceUnit: "km", volumeUnit: "l", ignored: ["Driver"],
    columns: { date: "Date", odometer: "odometer (KM)", category: "Category", volume: "Fuel amount (L)", cost: "Total cost" },
  });
  const plain = ["Date", "Odometer", "Category", "Fuel amount", "Total cost"];
  expect(readLayout(plain, metric)).toMatchObject({ ok: true, ...metric });
  const err = (h: string[], u: Parameters<typeof readLayout>[1] = us) => { const r = readLayout(h, u); return r.ok ? null : r.error; };
  expect(err(["Date", "Mileage", "Category", "Gallons", "Total cost"])).toMatch(/no “Odometer”, “Fuel amount” columns/);
  expect(err([...plain, "Date (2)"])).toMatch(/two “Date”/);
  const gal = ["Date", "Odometer", "Category", "Fuel amount (gal)", "Total cost"];
  expect(err(gal, metric)).toMatch(/Which gallons/);
  expect(readLayout(gal, { ...us, volumeUnit: "gal_uk" })).toMatchObject({ volumeUnit: "gal_uk" });
});

test("the example file imports cleanly in every unit, and its rows are recognized", () => {
  for (const distanceUnit of ["mi", "km"] as const) for (const volumeUnit of ["gal_us", "gal_uk", "l"] as const) {
    const units = { distanceUnit, volumeUnit };
    const { fields, data } = exampleFile(units, cats);
    // Read back by an account with other units: the headings decide.
    const layout = readLayout(fields, volumeUnit === "gal_us" ? units : { distanceUnit: "km", volumeUnit: "l" });
    if (!layout.ok) throw new Error(layout.error);
    expect(layout).toMatchObject({ ...units, ignored: [] });
    const keys = exampleKeys(units, cats);
    expect(keys.size).toBe(data.length);
    for (const row of data) {
      const raw = Object.fromEntries(Object.entries(layout.columns).map(([k, h]) => [k, row[fields.indexOf(h)]]));
      const r = parseRow(raw, { ...o, ...units, dateFormat: "ymd" }, cats);
      expect(r.ok && keys.has(duplicateKey(r.row))).toBe(true);
    }
  }
});

test("works out how decimals are written", () => {
  expect(guessDecimal(["49,000", "$1,234.56", "10"], ",")).toBe(".");
  expect(guessDecimal(["49.000", "1.234,56"], ";")).toBe(",");
  expect(guessDecimal(["49000", "30,5"], ",")).toBe(",");
  expect(guessDecimal(["49.000"], ";")).toBe(",");
  expect(guessDecimal(["49,000", "10.123"], ",")).toBe(".");
  expect(guessDecimal(["10.5", "30,5"], ",")).toBeNull();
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
  expect(guessDateFormat(["2026-01-02", "1/2/2026"])).toBeNull();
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

test("a fill-up row", () => {
  const r = parseRow({ date: "1/5/2026", odometer: "45,231", volume: "10", cost: "34.59", fullTank: "no" }, o, cats);
  expect(r).toMatchObject({ ok: true, row: { type: "fuel", categoryId: "fuel", cost: 34590, fullTank: false, odometer: toMetres(45231, "mi"), volume: toMillilitres(10, "gal_us") } });
});

test("other rows", () => {
  expect(parseRow({ date: "1/5/2026", cost: "600", category: "tires" }, o, cats)).toMatchObject({ ok: true, row: { type: "service", categoryId: "tires", odometer: null } });
  expect(parseRow({ date: "1/5/2026", cost: "90", category: "Insurance" }, o, cats)).toMatchObject({ ok: true, row: { type: "expense" } });
});

test("rows that can't be used say why", () => {
  const err = (raw: object) => { const r = parseRow(raw, o, cats); return r.ok ? null : r.error; };
  expect(err({ cost: "5" })).toBe("No date");
  expect(err({ date: "13/40/2026", cost: "5" })).toMatch(/Can’t read the date/);
  expect(err({ date: "1/5/2026" })).toBe("No cost");
  expect(err({ date: "1/5/2026", volume: "10", cost: "30" })).toMatch(/odometer/);
  expect(err({ date: "1/5/2026", cost: "40", category: "Oil change" })).toBe("“Oil change” isn’t one of your categories");
  expect(err({ date: "1/5/2026", cost: "40" })).toBe("No category");
  expect(err({ date: "1/5/2026", odometer: "5", volume: "10", cost: "40", category: "tires" })).toMatch(/can’t have a fuel amount/);
  expect(err({ date: "1/5/2026", odometer: "5", volume: "10", cost: "-3" })).toMatch(/negative/);
});

test("duplicates and formula cells", () => {
  expect(duplicateKey({ date: "2026-01-01", odometer: 1000, cost: 500 })).toBe(duplicateKey({ date: "2026-01-01", odometer: 1001, cost: 501 }));
  expect(safeCell("=HYPERLINK()")).toBe("'=HYPERLINK()");
  expect(safeCell("Shell")).toBe("Shell");
});

test("recognizes the app's own export", () => {
  expect(readLayout(["Date", "Vehicle", "Odometer (mi)", "Category", "Description", "Fuel amount (gal)", "Price per gal", "Total cost (USD)", "Full tank", "Missed fill-up", "Vendor", "Notes"], us)).toMatchObject({ ignored: ["Price per gal"], columns: { vehicle: "Vehicle",
    date: "Date", odometer: "Odometer (mi)", category: "Category", description: "Description", volume: "Fuel amount (gal)",
    cost: "Total cost (USD)", fullTank: "Full tank", missedPrevious: "Missed fill-up", vendor: "Vendor", notes: "Notes",
  } });
});

test("a date too far out to be real is a problem row", () => {
  const row = (date: string) => parseRow({ date, category: "Insurance", cost: "5" }, { ...o, dateFormat: "ymd" }, cats);
  for (const d of ["9999-12-31", "2100-01-02", "1899-12-31", "0100-01-01"]) expect(row(d)).toEqual({ ok: false, error: "The date should be between 1900 and 2100" });
  for (const d of ["1900-01-01", "2100-01-01"]) expect(row(d).ok).toBe(true);
});

test("money back", () => {
  const cost = (raw: object) => { const r = parseRow({ date: "1/5/2026", ...raw }, o, [...cats, { id: "sale", name: "Sale", credit: true }]); return r.ok && r.row.cost; };
  expect(cost({ cost: "-20", category: "Maintenance" })).toBe(-20000);
  expect(cost({ cost: "($20.00)", category: "Maintenance" })).toBe(-20000);
  // A sale is money in either way it's written.
  expect(cost({ cost: "-8000", category: "Sale" })).toBe(8000000);
  expect(cost({ cost: "8000", category: "Sale" })).toBe(8000000);
});

test("text that looks like a formula survives the trip out and back", () => {
  for (const s of ["=1+1", "-20% coupon", "'-quoted", "''=x", "'90s radio", "O'Reilly", ""]) expect(unguard(safeCell(s))).toBe(s);
  expect(parseRow({ date: "1/5/2026", cost: "5", category: "Tires", description: "'+2 spare", vendor: "'@Shop" }, o, cats)).toMatchObject({ row: { description: "+2 spare", vendor: "@Shop" } });
});

test("lines of a visit go back together, and are recognized whole, in part or alone", () => {
  const row = (raw: object) => { const r = parseRow({ date: "1/5/2026", odometer: "45,000", ...raw }, o, cats); if (!r.ok) throw new Error(r.error); return r.row; };
  const oil = row({ entry: "7", category: "Maintenance", cost: "60", vendor: "Joe's" });
  const tires = row({ entry: "7", category: "Tires", cost: "240" });
  const bill = row({ entry: "7", type: "Other cost", category: "Insurance", cost: "90", odometer: "" });
  const [visit, other, ...rest] = toVisits([oil, tires, bill]);
  expect(rest).toEqual([]);
  expect(visit).toMatchObject({ type: "service", vendor: "Joe's", items: [{ cost: 60000 }, { cost: 240000 }] });
  expect(other).toMatchObject({ type: "expense", items: [{ cost: 90000 }] });
  expect(toVisits([{ ...oil, entry: null }, { ...tires, entry: null }])).toHaveLength(2);

  const known = new Set(loggedKeys(visit));
  expect(isLogged(visit, known)).toBe(true);
  for (const r of [oil, tires]) expect(isLogged(toVisits([r])[0], known)).toBe(true);
  expect(isLogged(toVisits([oil, row({ entry: "7", category: "Tires", cost: "9" })])[0], known)).toBe(false);
  expect(isLogged(toVisits([row({ category: "Insurance", cost: "60" })])[0], known)).toBe(false);
  // Shown with one decimal, a reading moves a little.
  for (let m = 72_000_000; m < 72_000_400; m += 7) {
    const at = { ...visit, odometer: m };
    expect(isLogged({ ...at, odometer: toMetres(Number((m / 1609.344).toFixed(1)), "mi") }, new Set(loggedKeys(at)))).toBe(true);
  }
});
