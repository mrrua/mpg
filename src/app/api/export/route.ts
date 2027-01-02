import Papa from "papaparse";
import { currentUser } from "@/lib/auth";
import { distanceHeading, safeCell, TYPE_NAMES, volumeHeading } from "@/lib/csv";
import { readFilters } from "@/lib/filters";
import { datesFor, garageFor, getCategories, getPrefs } from "@/lib/store";
import { distanceInput, fromMilli, fromMillilitres, moneyInput, volumeInput, volumeShort } from "@/lib/units";

/** The report's filters as a spreadsheet, one row per cost. Headings match the ones the import expects. */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response("Log in first", { status: 401 });
  const prefs = getPrefs(user.id);
  const cats = getCategories(user.id);
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const garage = garageFor(user.id);
  const { range, vehicles, categories } = readFilters(Object.fromEntries(new URL(request.url).searchParams), garage.map((v) => v.id), cats, datesFor(user.id)());
  const vol = volumeShort(prefs.volumeUnit);

  // Numbered in date order, so the import can put the lines of each visit back together.
  const rows = garage
    .filter((v) => vehicles.includes(v.id))
    .flatMap((v) => v.events.filter((e) => (!range.from || e.date >= range.from) && (!range.to || e.date <= range.to)).map((e) => ({ v, e, items: e.items.filter((i) => categories.includes(i.categoryId)) })))
    .filter(({ items }) => items.length)
    .sort((a, b) => a.e.date.localeCompare(b.e.date))
    .flatMap(({ v, e, items }, n) => items.map((i) => [
      e.date,
      safeCell(v.name),
      n + 1,
      TYPE_NAMES[e.type],
      e.odometer === null ? "" : distanceInput(e.odometer, prefs.distanceUnit),
      safeCell(names.get(i.categoryId) ?? ""),
      safeCell(i.description),
      e.fuel ? volumeInput(e.fuel.volume, prefs.volumeUnit) : "",
      e.fuel ? (fromMilli(i.cost) / fromMillilitres(e.fuel.volume, prefs.volumeUnit)).toFixed(3) : "",
      moneyInput(i.cost),
      e.fuel ? (e.fuel.fullTank ? "yes" : "no") : "",
      e.fuel ? (e.fuel.missedPrevious ? "yes" : "no") : "",
      safeCell(e.vendor),
      safeCell(e.notes),
    ]));

  const csv = Papa.unparse({
    fields: [
      "Date", "Vehicle", "Entry number", "Entry type", distanceHeading(prefs.distanceUnit), "Category", "Description", volumeHeading(prefs.volumeUnit), `Price per ${vol}`,
      `Total cost (${prefs.currency})`, "Full tank", "Missed fill-up", "Vendor", "Notes",
    ],
    data: rows,
  });
  // The leading mark tells Excel the file is UTF-8.
  return new Response(`\ufeff${csv}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="mpg-history.csv"', "Cache-Control": "no-store" },
  });
}
