import { expect, test } from "vitest";
import { carry, type Draft } from "@/lib/draft";
import { suggest } from "@/lib/suggest";

const cats = [{ id: "maintenance" }, { id: "tires" }, { id: "insurance" }];
const fresh = (type: "fuel" | "service" | "expense", categoryId = type === "fuel" ? "fuel" : "maintenance") =>
  ({ type, date: "", odometer: "", vendor: "", notes: "", volume: "", fullTank: true, missedPrevious: false, reminders: {}, items: [{ categoryId, description: "", cost: "", back: false }] });
const typed: Draft = { v: { ...fresh("fuel"), date: "2026-01-02", odometer: "51,000", vendor: "Costco", notes: "Windy", volume: "10", fullTank: false, items: [{ categoryId: "fuel", description: "", cost: "30", back: false }] }, price: "3.000", touched: ["volume", "total"], parked: null };

test("another car keeps everything", () => {
  expect(carry(typed, fresh("fuel"), cats)).toEqual(typed);
});

test("another type keeps what applies, and switching back loses nothing", () => {
  const service = carry(typed, fresh("service"), cats);
  expect(service.v).toMatchObject({ type: "service", date: "2026-01-02", odometer: "51,000", vendor: "Costco", notes: "Windy", items: fresh("service").items });
  service.v.items = [{ categoryId: "tires", description: "Two tires", cost: "240", back: false }];
  const expense = carry(service, fresh("expense", "insurance"), cats);
  expect(expense.v.items).toEqual(service.v.items);
  const back = carry(expense, fresh("fuel"), cats);
  expect(back).toMatchObject({ v: typed.v, price: "3.000", touched: ["volume", "total"] });
  expect(carry(back, fresh("service"), cats).v.items).toEqual(service.v.items);
});

test("a category the other car doesn't have falls back, and an empty line starts fresh", () => {
  const d: Draft = { ...typed, v: { ...fresh("service"), items: [{ categoryId: "someone-elses", description: "Wax", cost: "5", back: false }] } };
  expect(carry(d, fresh("service"), cats).v.items).toEqual([{ categoryId: "maintenance", description: "Wax", cost: "5", back: false }]);
  expect(carry({ ...typed, v: fresh("service") }, fresh("expense", "insurance"), cats).v.items[0].categoryId).toBe("insurance");
});

test("suggests names already used, this car's first and each once", () => {
  const e = (type: string, date: string, vendor: string | null, description: string | null = null, cost = 30_000) =>
    ({ type, date, createdAt: new Date(0), vendor, items: [{ description, cost }], fuel: type === "fuel" ? { volume: 10_000 } : null });
  const mine = [e("fuel", "2026-01-01", "costco"), e("fuel", "2026-01-09", " Costco "), e("fuel", "2026-01-05", "Shell"), e("fuel", "2026-01-10", null, null, 0), e("service", "2026-01-03", "Joe’s", "Oil change")];
  const others = [e("fuel", "2026-01-11", "BP"), e("service", "2026-01-11", "Tire Hut", "oil change")];
  expect(suggest(mine, others, "fuel")).toEqual({ vendors: ["Costco", "Shell", "BP"], chips: ["Costco", "Shell"], descriptions: [], lastPrice: 3 });
  expect(suggest(mine, others, "service")).toEqual({ vendors: ["Joe’s", "Tire Hut"], chips: [], descriptions: ["Oil change"], lastPrice: null });
  expect(suggest([], others, "fuel").chips).toEqual(["BP"]);
});
