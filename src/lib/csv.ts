import { plausibleDate } from "./entry";
import { toMetres, toMilli, toMillilitres, volumeShort, type DistanceUnit, type VolumeUnit } from "./units";

/** The import's layout. Column order doesn't matter, headings do. The export uses the same ones. */
export const FIELDS = [
  { key: "date", heading: "Date", required: true },
  { key: "odometer", heading: "Odometer", required: true },
  { key: "category", heading: "Category", required: true },
  { key: "description", heading: "Description", required: false },
  { key: "volume", heading: "Fuel amount", required: true },
  { key: "cost", heading: "Total cost", required: true },
  { key: "fullTank", heading: "Full tank", required: false },
  { key: "missedPrevious", heading: "Missed fill-up", required: false },
  { key: "vendor", heading: "Vendor", required: false },
  { key: "notes", heading: "Notes", required: false },
  { key: "vehicle", heading: "Vehicle", required: false },
  { key: "entry", heading: "Entry number", required: false },
  { key: "type", heading: "Entry type", required: false },
] as const;

export type FieldKey = (typeof FIELDS)[number]["key"];
export type RawRow = Partial<Record<FieldKey, string>>;
export type DateFormat = "ymd" | "mdy" | "dmy";
export type ParseOptions = {
  dateFormat: DateFormat;
  decimal: "." | ",";
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
};
export type CategoryRef = { id: string; name: string; credit?: boolean };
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
  /** Rows with the same one are lines of the same visit. */
  entry: string | null;
};
export type RowResult = { ok: true; row: ParsedRow } | { ok: false; error: string };

/** What the export writes under “Entry type”. */
export const TYPE_NAMES = { fuel: "Fill-up", service: "Service", expense: "Other cost" } as const;
export const SERVICE_CATEGORIES = new Set(["maintenance", "repair", "tires"]);

const norm = (s: string) => s.toLowerCase().replace(/[_\-.?\ufeff]+/g, " ").replace(/\s+/g, " ").trim();

export const volumeHeading = (u: VolumeUnit) => `Fuel amount (${u === "gal_uk" ? "UK gal" : volumeShort(u)})`;
export const distanceHeading = (u: DistanceUnit) => `Odometer (${u})`;

type Units = { distanceUnit: DistanceUnit; volumeUnit: VolumeUnit };
export type Layout = Units & { columns: Partial<Record<FieldKey, string>>; ignored: string[] };

/** Finds each column by its heading. Units come from the heading, as in “Odometer (km)”, or else from the account. */
export function readLayout(headers: string[], prefs: Units): ({ ok: true } & Layout) | { ok: false; error: string } {
  const columns: Layout["columns"] = {};
  const ignored: string[] = [];
  for (const h of headers) {
    const name = norm(h.replace(/\(.*\)/, ""));
    const f = FIELDS.find((f) => norm(f.heading) === name);
    if (f && columns[f.key] !== undefined) return { ok: false, error: `This file has two “${f.heading}” columns. Keep one.` };
    if (f) columns[f.key] = h;
    else ignored.push(h);
  }
  const missing = FIELDS.filter((f) => f.required && columns[f.key] === undefined).map((f) => `“${f.heading}”`);
  if (missing.length) return { ok: false, error: `This file has no ${missing.join(", ")} column${missing.length === 1 ? "" : "s"}. Use the headings from the example file.` };

  const unit = (k: FieldKey) => norm(columns[k]!.match(/\((.*)\)/)?.[1] ?? "");
  const [d, v] = [unit("odometer"), unit("volume")];
  const distanceUnit = !d ? prefs.distanceUnit : /^(mi|miles?)$/.test(d) ? "mi" : /^(km|kilomet(er|re)s?)$/.test(d) ? "km" : null;
  if (!distanceUnit) return { ok: false, error: `The odometer’s unit, “${d}”, should be mi or km.` };
  const gallons = v.match(/^(?:(us|uk) )?gal(?:lons?)?$/);
  // A plain “gal” means whichever gallon the account uses.
  const volumeUnit = !v ? prefs.volumeUnit : /^(l|lit(er|re)s?)$/.test(v) ? "l"
    : gallons?.[1] ? (`gal_${gallons[1]}` as VolumeUnit) : gallons && prefs.volumeUnit !== "l" ? prefs.volumeUnit : null;
  if (!volumeUnit) return { ok: false, error: gallons ? "Which gallons? Change the fuel heading to “Fuel amount (US gal)” or “Fuel amount (UK gal)”." : `The fuel unit, “${v}”, should be US gal, UK gal or L.` };
  return { ok: true, columns, ignored, distanceUnit, volumeUnit };
}

/** The example file: a full tank, a partial one, a service visit, another full tank and a bill with no odometer reading. */
export function exampleFile({ distanceUnit, volumeUnit }: Units, categories: CategoryRef[]) {
  const name = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const odo = distanceUnit === "mi" ? ["41250", "41420", "41560", "41600"] : ["66400", "66670", "66900", "66960"];
  const fuel = { gal_us: ["11.4", "5", "6.1"], gal_uk: ["9.5", "4.2", "5.1"], l: ["43.2", "19", "23"] }[volumeUnit];
  return {
    fields: ["Date", distanceHeading(distanceUnit), "Category", "Description", volumeHeading(volumeUnit), "Total cost", "Full tank"],
    data: [
      ["2025-03-02", odo[0], name("fuel"), "", fuel[0], "37.05", "yes"],
      ["2025-03-09", odo[1], name("fuel"), "", fuel[1], "16.50", "no"],
      ["2025-03-14", odo[2], name("maintenance"), "Oil change", "", "62.00", ""],
      ["2025-03-16", odo[3], name("fuel"), "", fuel[2], "20.15", "yes"],
      ["2025-04-01", "", name("insurance"), "Six months", "", "480.00", ""],
    ],
  };
}

/** Example rows people left in above their own, so they don't end up in the history. */
export function exampleKeys(units: Units, categories: CategoryRef[]): Set<string> {
  const { data } = exampleFile(units, categories);
  return new Set(data.flatMap(([date, odometer, category, description, volume, cost, fullTank]) => {
    const r = parseRow({ date, odometer, category, description, volume, cost, fullTank }, { ...units, dateFormat: "ymd", decimal: "." }, categories);
    return r.ok ? [duplicateKey(r.row)] : [];
  }));
}

/** Null when the dates could be read either way, like 3/4/2026. */
export function guessDateFormat(samples: string[]): DateFormat | null {
  let slashed = false;
  for (const s of samples) {
    const p = s.trim().split(/[\/.\-]/);
    if (/^\d{4}$/.test(p[0])) continue; // Read as year first whatever the format is.
    if (Number(p[1]) > 12) return "mdy";
    if (Number(p[0]) > 12) return "dmy";
    slashed = true;
  }
  return slashed ? null : "ymd";
}

/** Whether 1,5 or 1.5 is one and a half in this file. Spreadsheets that write commas separate columns with semicolons. Null when it uses both. */
export function guessDecimal(samples: string[], delimiter: string): "." | "," | null {
  const seen = new Set<string>();
  for (const sample of samples) {
    const s = sample.replace(/[^\d.,]/g, "");
    const marks = s.match(/[.,]/g) ?? [];
    const last = marks.at(-1);
    if (!last) continue;
    const [whole, rest] = [s.slice(0, s.lastIndexOf(last)), s.slice(s.lastIndexOf(last) + 1)];
    if (new Set(marks).size === 2) seen.add(last);
    else if (marks.length > 1) seen.add(last === "." ? "," : ".");
    else if (rest.length !== 3 || !/^[1-9]\d{0,2}$/.test(whole)) seen.add(last); // 49,000 could be either.
  }
  if (seen.size > 1) return null;
  return seen.has(",") || (!seen.size && delimiter === ";") ? "," : ".";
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

const clip = (s: string | undefined, max: number) => unguard(s ?? "").trim().slice(0, max) || null;

export function parseRow(raw: RawRow, o: ParseOptions, categories: CategoryRef[]): RowResult {
  const fail = (error: string): RowResult => ({ ok: false, error });

  if (!raw.date?.trim()) return fail("No date");
  const date = parseDate(raw.date, o.dateFormat);
  if (!date) return fail(`Can’t read the date “${raw.date.trim().slice(0, 30)}”`);
  if (!plausibleDate(date)) return fail("The date should be between 1900 and 2100");

  const n = (k: FieldKey) => parseNumber(raw[k], o.decimal);
  const [odometer, volume, cost] = [n("odometer"), n("volume"), n("cost")];
  for (const [label, v] of [["odometer", odometer], ["fuel amount", volume], ["cost", cost]] as const) {
    if (v !== null && Number.isNaN(v)) return fail(`The ${label} isn’t a number`);
    if (v !== null && v < 0 && label !== "cost") return fail(`The ${label} is negative`);
    if (v !== null && v > 1e9) return fail(`The ${label} is too large`);
  }

  const isFuel = volume !== null && volume > 0;
  if (isFuel && odometer === null) return fail("A fill-up needs an odometer reading");
  if (cost === null) return fail("No cost");
  if (isFuel && cost < 0) return fail("A fill-up’s cost is negative. Put money back on a row of its own, with a category");
  if (Math.abs(cost) > 1e9) return fail("The cost is too large");

  const fullTank = parseFlag(raw.fullTank, true);
  const missedPrevious = parseFlag(raw.missedPrevious, false);
  if (isFuel && fullTank === null) return fail("Full tank should be yes or no");
  if (isFuel && missedPrevious === null) return fail("Missed fill-up should be yes or no");

  const wanted = raw.category ? norm(unguard(raw.category)) : "";
  const match = categories.find((c) => norm(c.name) === wanted || c.id === wanted);
  if (!isFuel && match?.id === "fuel") return fail("A fuel row needs a fuel amount");
  if (isFuel && match && match.id !== "fuel") return fail(`A ${match.name} row can’t have a fuel amount`);
  if (!wanted && !isFuel) return fail("No category");
  if (wanted && !match) return fail(`“${raw.category!.trim().slice(0, 40)}” isn’t one of your categories`);
  const categoryId = match?.id ?? "fuel";

  const type = norm(raw.type ?? "");
  return {
    ok: true,
    row: {
      type: isFuel ? "fuel" : type === "service" ? "service" : type === "other cost" ? "expense" : SERVICE_CATEGORIES.has(categoryId) ? "service" : "expense",
      date,
      odometer: odometer === null ? null : toMetres(odometer, o.distanceUnit),
      volume: isFuel ? toMillilitres(volume!, o.volumeUnit) : null,
      fullTank: fullTank ?? true,
      missedPrevious: missedPrevious ?? false,
      categoryId,
      description: clip(raw.description, 200),
      // Below zero is money back. A category that's money coming in, such as a sale, already counts that way.
      cost: match?.credit ? Math.abs(toMilli(cost)) : toMilli(cost),
      vendor: clip(raw.vendor, 120),
      notes: clip(raw.notes, 2000),
      entry: raw.entry?.trim() || null,
    },
  };
}

/** Same day, same cost and same reading means the row is almost certainly already there. */
export const duplicateKey = (r: { date: string; odometer: number | null; cost: number }) =>
  `${r.date}|${r.odometer === null ? "" : Math.round(r.odometer / 200)}|${Math.round(r.cost / 10)}`;

/** One entry: a fill-up, or everything done and paid for in one visit. */
export type Visit = Pick<ParsedRow, "type" | "date" | "odometer" | "volume" | "fullTank" | "missedPrevious" | "vendor" | "notes"> & {
  items: Pick<ParsedRow, "categoryId" | "description" | "cost">[];
};

/** Puts the lines of each visit back together. Without an entry number, every row is an entry of its own. */
export function toVisits<R extends ParsedRow>(rows: R[]): (Visit & { rows: R[] })[] {
  const groups = Map.groupBy(rows, (r) => (r.entry && r.type !== "fuel" ? `${r.entry}|${r.date}|${r.odometer}` : r));
  return [...groups.values()].map((rows) => {
    const [{ date, odometer, volume, fullTank, missedPrevious }] = rows;
    return {
      type: rows.find((r) => r.type === "service")?.type ?? rows[0].type,
      date, odometer, volume, fullTank, missedPrevious,
      vendor: rows.find((r) => r.vendor)?.vendor ?? null, notes: rows.find((r) => r.notes)?.notes ?? null,
      items: rows.map(({ categoryId, description, cost }) => ({ categoryId, description, cost })), rows,
    };
  });
}

type Logged = Pick<Visit, "date" | "odometer" | "items">;
const total = (v: Logged) => v.items.reduce((n, i) => n + i.cost, 0);

/** What an entry already logged is recognized by: its total, and each of its lines. */
export const loggedKeys = (v: Logged) => [duplicateKey({ ...v, cost: total(v) }), ...v.items.map((i) => `${duplicateKey({ ...v, cost: i.cost })}|${i.categoryId}`)];

/** Whether a visit is already there, whole or as lines of another. A filtered export leaves some lines out, and older ones had no entry numbers. */
export function isLogged(v: Logged, known: ReadonlySet<string>): boolean {
  // Writing a reading in miles or km can move it by half a tenth, sometimes into the next step of the key.
  const readings = v.odometer === null ? [null] : [v.odometer - 85, v.odometer + 85];
  const has = (cost: number, end = "") => readings.some((odometer) => known.has(duplicateKey({ date: v.date, odometer, cost }) + end));
  return has(total(v)) || v.items.every((i) => has(i.cost, `|${i.categoryId}`));
}

/** Text cells that start like a formula would run when the file is opened in a spreadsheet, so those get a ' in front. */
export const safeCell = (s: string | null) => (s && /^'*[=+\-@\t\r]/.test(s) ? `'${s}` : (s ?? ""));
/** Takes that ' off again. */
export const unguard = (s: string) => (/^'+[=+\-@\t\r]/.test(s) ? s.slice(1) : s);
