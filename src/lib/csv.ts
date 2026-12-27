import { toMetres, toMilli, toMillilitres, type DistanceUnit, type VolumeUnit } from "./units";

export const FIELDS = [
  { key: "date", label: "Date", hints: ["date", "day", "when"] },
  { key: "odometer", label: "Odometer", hints: ["odometer", "odo", "mileage", "miles", "km", "kilometers", "reading"] },
  { key: "volume", label: "Fuel amount", hints: ["gallons", "gal", "liters", "litres", "volume", "quantity", "fuel amount", "fuel"] },
  { key: "unitPrice", label: "Fuel price per unit", hints: ["price per gallon", "price/gal", "price per liter", "ppg", "unit price", "price"] },
  { key: "cost", label: "Total cost", hints: ["total cost", "total", "cost", "amount", "total price", "paid"] },
  { key: "category", label: "Category", hints: ["category", "type", "kind"] },
  { key: "description", label: "What was done", hints: ["description", "service", "services", "work", "what", "item"] },
  { key: "vendor", label: "Station or shop", hints: ["vendor", "station", "shop", "location", "place", "store"] },
  { key: "notes", label: "Notes", hints: ["notes", "note", "comment", "comments", "memo"] },
  { key: "fullTank", label: "Full tank (yes/no)", hints: ["full tank", "full", "filled", "full tank?"] },
  { key: "missedPrevious", label: "Missed a fill-up (yes/no)", hints: ["missed", "missed fill-up", "missed fillup"] },
] as const;

export type FieldKey = (typeof FIELDS)[number]["key"];
export type RawRow = Partial<Record<FieldKey, string>>;
export type DateFormat = "ymd" | "mdy" | "dmy";
export type ParseOptions = {
  dateFormat: DateFormat;
  decimal: "." | ",";
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
  /** Used for non-fuel rows whose category is blank or unknown. */
  fallbackCategory: string;
};
export type CategoryRef = { id: string; name: string };
export type ParsedRow = {
  type: "fuel" | "service" | "expense";
  date: string;
  odometer: number | null;
  volume: number | null;
  fullTank: boolean;
  missedPrevious: boolean;
  categoryId: string;
  description: string | null;
  cost: number;
  vendor: string | null;
  notes: string | null;
};
export type RowResult = { ok: true; row: ParsedRow } | { ok: false; error: string };

export const SERVICE_CATEGORIES = new Set(["maintenance", "repair", "tires"]);

const norm = (s: string) => s.toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();

/** Best guess at which column holds what. Exact names win over partial ones; each column is used once. */
export function guessColumns(headers: string[]): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {};
  const used = new Set<string>();
  const names = headers.map((h) => ({ raw: h, n: norm(h) }));
  for (const exact of [true, false])
    for (const f of FIELDS) {
      if (out[f.key]) continue;
      const hit = f.hints
        .map((hint) => names.find(({ raw, n }) => !used.has(raw) && (exact ? n === norm(hint) : hint.length > 3 && n.includes(norm(hint)))))
        .find(Boolean);
      if (hit) {
        out[f.key] = hit.raw;
        used.add(hit.raw);
      }
    }
  return out;
}

export function guessDateFormat(samples: string[]): DateFormat {
  let dmy = false;
  for (const s of samples) {
    const p = s.trim().split(/[\/.\-\s T]/);
    if (/^\d{4}$/.test(p[0])) return "ymd";
    if (Number(p[1]) > 12) return "mdy";
    if (Number(p[0]) > 12) dmy = true;
  }
  return dmy ? "dmy" : "mdy";
}

export function parseDate(text: string, format: DateFormat): string | null {
  const m = text.trim().match(/^(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4})(?:[T ,].*)?$/);
  if (!m) return null;
  const [a, b, c] = [m[1], m[2], m[3]];
  // A leading four-digit year is unambiguous whatever format was picked.
  const [ys, mo, d] = a.length === 4 || format === "ymd" ? [a, b, c] : format === "mdy" ? [c, a, b] : [c, b, a];
  if (ys.length !== 4 && ys.length !== 2) return null;
  const y = ys.length === 2 ? 2000 + Number(ys) - (Number(ys) > 69 ? 100 : 0) : Number(ys);
  const date = new Date(Date.UTC(y, Number(mo) - 1, Number(d)));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) return null;
  return date.toISOString().slice(0, 10);
}

/** Null when blank, NaN when it isn't a number. */
export function parseNumber(text: string | undefined, decimal: "." | ","): number | null {
  if (!text?.trim()) return null;
  let s = text.replace(/[\s\u00a0']/g, "").replace(/^[^\d\-(.,]+/, "").replace(/[^\d).,]+$/, "");
  const negative = /^\(.*\)$/.test(s) || s.startsWith("-");
  s = s.replace(/[()]/g, "").replace(/^-/, "").replace(/^[^\d.,]+/, "");
  s = decimal === "," ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  return negative ? -Number(s) : Number(s);
}

const YES = new Set(["yes", "y", "true", "1", "x", "full"]);
const NO = new Set(["no", "n", "false", "0", "partial"]);
function parseFlag(text: string | undefined, blank: boolean): boolean | null {
  const s = text?.trim().toLowerCase();
  if (!s) return blank;
  return YES.has(s) ? true : NO.has(s) ? false : null;
}

const clip = (s: string | undefined, max: number) => s?.trim().slice(0, max) || null;

export function parseRow(raw: RawRow, o: ParseOptions, categories: CategoryRef[]): RowResult {
  const fail = (error: string): RowResult => ({ ok: false, error });

  if (!raw.date?.trim()) return fail("No date");
  const date = parseDate(raw.date, o.dateFormat);
  if (!date) return fail(`Can't read the date "${raw.date.trim().slice(0, 30)}"`);

  const n = (k: FieldKey) => parseNumber(raw[k], o.decimal);
  const [odometer, volume, unitPrice] = [n("odometer"), n("volume"), n("unitPrice")];
  let cost = n("cost");
  for (const [label, v] of [["odometer", odometer], ["fuel amount", volume], ["fuel price", unitPrice], ["cost", cost]] as const) {
    if (v !== null && Number.isNaN(v)) return fail(`The ${label} isn't a number`);
    if (v !== null && v < 0) return fail(`The ${label} is negative`);
    if (v !== null && v > 1e9) return fail(`The ${label} is too large`);
  }

  const isFuel = volume !== null && volume > 0;
  if (isFuel && odometer === null) return fail("A fill-up needs an odometer reading");
  if (cost === null && isFuel && unitPrice !== null) cost = volume! * unitPrice;
  if (cost === null) return fail("No cost");

  const fullTank = parseFlag(raw.fullTank, true);
  const missedPrevious = parseFlag(raw.missedPrevious, false);
  if (isFuel && fullTank === null) return fail("Full tank should be yes or no");
  if (isFuel && missedPrevious === null) return fail("Missed a fill-up should be yes or no");

  const wanted = raw.category ? norm(raw.category) : "";
  const match = categories.find((c) => norm(c.name) === wanted || c.id === wanted);
  if (!isFuel && match?.id === "fuel") return fail("A fuel row needs a fuel amount");
  const categoryId = isFuel ? "fuel" : (match?.id ?? o.fallbackCategory);
  // Keep category text the app doesn't know, so nothing from the file is lost.
  const description = clip(raw.description, 200) ?? (!isFuel && !match ? clip(raw.category, 200) : null);

  return {
    ok: true,
    row: {
      type: isFuel ? "fuel" : SERVICE_CATEGORIES.has(categoryId) ? "service" : "expense",
      date,
      odometer: odometer === null ? null : toMetres(odometer, o.distanceUnit),
      volume: isFuel ? toMillilitres(volume!, o.volumeUnit) : null,
      fullTank: fullTank ?? true,
      missedPrevious: missedPrevious ?? false,
      categoryId,
      description,
      cost: toMilli(cost),
      vendor: clip(raw.vendor, 120),
      notes: clip(raw.notes, 2000),
    },
  };
}

/** Same day, same cost and same reading means the row is almost certainly already there. */
export const duplicateKey = (r: { date: string; odometer: number | null; cost: number }) =>
  `${r.date}|${r.odometer === null ? "" : Math.round(r.odometer / 200)}|${Math.round(r.cost / 10)}`;

/** Text cells that start like a formula would run when the file is opened in a spreadsheet. */
export const safeCell = (s: string | null) => (s && /^[=+\-@\t\r]/.test(s) ? `'${s}` : (s ?? ""));
