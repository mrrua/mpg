import { costIn, costPerMetre, fuelSegments, fuelUse, readings, type CategoryFilter, type MetricVehicle } from "./metrics";
import { costPerDistance, formatEfficiency, formatUnitPrice, type Prefs } from "./units";

const ALL = { from: null, to: null };

/** The headline numbers for one vehicle over its whole history. */
export function summarize(v: MetricVehicle, filter: CategoryFilter, p: Prefs) {
  const segments = fuelSegments(v);
  const last = segments.at(-1);
  const average = fuelUse(segments, ALL);
  const perMetre = costPerMetre(v, ALL, filter);
  return {
    costPer: perMetre === null ? null : formatUnitPrice(costPerDistance(perMetre, p.distanceUnit), p),
    lastEfficiency: last ? formatEfficiency(last.distance, last.volume, p) : null,
    averageEfficiency: average ? formatEfficiency(average.distance, average.volume, p) : null,
    odometer: readings(v).at(-1)!.odometer,
    spent: costIn(v, ALL, filter),
    segments: new Map(segments.map((s) => [s.eventId, s])),
  };
}
