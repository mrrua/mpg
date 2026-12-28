import type { Part } from "@/components/mile-bar";
import { distanceIn, spendByCategory, type CategoryFilter, type MetricVehicle, type Range } from "./metrics";
import { costPerDistance, formatMoney, formatUnitPrice, type Prefs } from "./units";

type Cat = { id: string; name: string };
const SLOTS = 8;

/** The first seven categories keep a color each. The rest share the last one. */
export const categorySlots = (cats: Cat[]) => new Map(cats.map((c, i) => [c.id, Math.min(i + 1, SLOTS)]));

/** What one mile paid for, biggest first. Money coming back isn't a slice, so it's left out. */
export function breakdown(vs: MetricVehicle[], range: Range, filter: CategoryFilter, cats: Cat[], p: Prefs): Part[] {
  const distance = vs.reduce((n, v) => n + distanceIn(v, range), 0);
  if (distance <= 0) return [];
  const slots = categorySlots(cats);
  const spend = spendByCategory(vs, range, filter);
  const costs = cats.map((c) => ({ c, cost: spend.get(c.id) ?? 0 })).filter((x) => x.cost > 0).sort((a, b) => b.cost - a.cost);
  const total = costs.reduce((n, x) => n + x.cost, 0);
  return costs.map(({ c, cost }) => ({
    key: c.id, name: c.name, slot: slots.get(c.id)!, share: cost / total,
    each: formatUnitPrice(costPerDistance(cost / distance, p.distanceUnit), p), total: formatMoney(cost, p, { whole: true }),
  }));
}
