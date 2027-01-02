import "server-only";
import type { Category } from "./store";
import { SERVICE_CATEGORIES } from "./csv";
import { volumeShort, type Prefs } from "./units";

export const formUnits = (p: Prefs) => ({
  distance: p.distanceUnit,
  volume: volumeShort(p.volumeUnit),
  currency: p.currency,
  decimals: new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).resolvedOptions().maximumFractionDigits!,
});

/** Fuel has its own form. Service work comes first when logging service, last otherwise. */
export function formCategories(cats: Category[], type: string) {
  const rank = (c: Category) => (SERVICE_CATEGORIES.has(c.id) === (type === "service") ? 0 : 1);
  return cats.filter((c) => c.id !== "fuel").sort((a, b) => rank(a) - rank(b)).map((c) => ({ id: c.id, name: c.name, credit: c.credit }));
}
