import { expect, test } from "vitest";
import { searchHistory } from "@/lib/history";

const names = new Map([["fuel", "Fuel"], ["tires", "Tires"]]);
const fill = { type: "fuel" as const, vendor: "Shell", notes: null, items: [{ categoryId: "fuel", description: null }] };
const tires = { type: "service" as const, vendor: "Joe’s Café", notes: "Two-year warranty", items: [{ categoryId: "tires", description: "Front pair" }] };
const find = (q: string, type: Parameters<typeof searchHistory>[2] = "all") => searchHistory([fill, tires], q, type, names);

test("searches descriptions, categories, shops and notes", () => {
  expect(find("")).toEqual([fill, tires]);
  for (const q of ["front", "TIRES", "joe's cafe", "warranty pair"]) expect(find(q)).toEqual([tires]);
  expect(find("fill-up")).toEqual([fill]);
  expect(find("front shell")).toEqual([]);
  expect(find("", "fuel")).toEqual([fill]);
  expect(find("shell", "service")).toEqual([]);
});
