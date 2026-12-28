/** What a vehicle looks like in the app: a body shape and a paint. Safe to use anywhere. */

export const BODIES = ["sedan", "hatchback", "wagon", "suv", "pickup", "van", "coupe", "motorcycle"] as const;
export type Body = (typeof BODIES)[number];
export const BODY_LABEL: Record<Body, string> = {
  sedan: "Sedan", hatchback: "Hatchback", wagon: "Station wagon", suv: "SUV", pickup: "Pickup", van: "Van", coupe: "Coupe", motorcycle: "Motorcycle",
};

export const PAINTS = ["yellow", "orange", "red", "pink", "violet", "blue", "teal", "green", "bronze", "white", "silver", "black"] as const;
export type Paint = (typeof PAINTS)[number];
export const PAINT_LABEL: Record<Paint, string> = {
  yellow: "Yellow", orange: "Orange", red: "Red", pink: "Pink", violet: "Purple", blue: "Blue", teal: "Teal", green: "Green",
  bronze: "Brown", white: "White", silver: "Silver", black: "Black",
};

export const asBody = (s: string): Body => (BODIES as readonly string[]).includes(s) ? (s as Body) : "sedan";
export const asPaint = (s: string): Paint => (PAINTS as readonly string[]).includes(s) ? (s as Paint) : "blue";

/** Chart colors 1 to 8 are tested to be told apart, so each paint borrows the nearest one. */
const CHART: Partial<Record<Paint, number>> = { blue: 1, orange: 2, teal: 3, yellow: 4, pink: 5, green: 6, violet: 7, red: 8 };
export const CHART_SLOTS = 8;

/** A chart color for each vehicle: its own paint where that's free, otherwise the next one left. */
export function chartSlots(vehicles: { id: string; paint: string }[]): Map<string, number> {
  const out = new Map<string, number>();
  const used = new Set<number>();
  for (const v of vehicles) {
    const slot = CHART[asPaint(v.paint)];
    if (slot && !used.has(slot)) { out.set(v.id, slot); used.add(slot); }
  }
  for (const v of vehicles) {
    if (out.has(v.id)) continue;
    const slot = Array.from({ length: CHART_SLOTS }, (_, i) => i + 1).find((s) => !used.has(s));
    if (slot) { out.set(v.id, slot); used.add(slot); }
  }
  return out;
}

/** The paint to suggest for a new vehicle: one that isn't in the garage yet. */
export const freshPaint = (taken: string[]): Paint =>
  (["blue", "orange", "green", "yellow", "red", "teal", "violet", "pink"] as const).find((p) => !taken.includes(p)) ?? "blue";
