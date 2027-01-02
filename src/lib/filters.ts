import { realDate } from "./entry";
import { addDays, type Range } from "./metrics";

export const PRESETS = [
  { key: "all", label: "All time" },
  { key: "90d", label: "Last 90 days" },
  { key: "12m", label: "Last 12 months" },
  { key: "ytd", label: "This year" },
  { key: "last", label: "Last year" },
  { key: "custom", label: "Custom dates" },
] as const;
export type Preset = (typeof PRESETS)[number]["key"];

/** Kept in the URL so a view can be bookmarked. A missing list means "the usual ones". */
export type Filters = { preset: Preset; range: Range;
  /** From was later than To, so they were read the other way round. */
  swapped: boolean; vehicles: string[]; categories: string[] };
type Params = Record<string, string | string[] | undefined>;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (s: string | undefined) => (s && ISO.test(s) && realDate(s) ? s : null);

export function readFilters(params: Params, vehicles: string[], categories: { id: string; onByDefault: boolean }[], today: string): Filters {
  const get = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const list = (k: string, known: string[], usual: string[]) => {
    const raw = get(k);
    return raw === undefined ? usual : raw.split(",").filter((x) => known.includes(x));
  };
  const preset = PRESETS.find((p) => p.key === get("range"))?.key ?? "all";
  const year = Number(today.slice(0, 4));
  const ranges: Record<Preset, Range> = {
    all: { from: null, to: null },
    "90d": { from: addDays(today, -90), to: null },
    "12m": { from: `${year - 1}${today.slice(4) === "-02-29" ? "-02-28" : today.slice(4)}`, to: null },
    ytd: { from: `${year}-01-01`, to: null },
    last: { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` },
    custom: { from: isoDate(get("from")), to: isoDate(get("to")) },
  };
  const { from, to } = ranges[preset];
  const swapped = !!from && !!to && from > to;
  return {
    preset,
    range: swapped ? { from: to, to: from } : { from, to },
    swapped,
    vehicles: list("v", vehicles, vehicles),
    categories: list("c", categories.map((c) => c.id), categories.filter((c) => c.onByDefault).map((c) => c.id)),
  };
}
