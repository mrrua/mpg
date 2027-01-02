"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mustHaveVehicle, UserError } from "./access";
import { requireUser } from "./auth";
import { FIELDS, isLogged, parseRow, toVisits, type ParsedRow } from "./csv";
import { parseEntry, realDate } from "./entry";
import { entryWarnings } from "./entry-check";
import { BODIES, PAINTS } from "./looks";
import { addDays, oddReadings } from "./metrics";
import * as store from "./store";
import { isTimeZone } from "./today";
import { CURRENCIES, formatDate, formatDistance, toMetres, toMilli, toMillilitres } from "./units";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; warning?: boolean };

/** Something that looks like a slip. The person can say it's right and save it anyway. */
class Doubt extends Error {}

/** Turns expected problems into messages. Anything else, including redirects, passes through. */
async function run<T extends object>(work: (userId: string) => T): Promise<Result<T>> {
  const user = await requireUser();
  try {
    const out = work(user.id);
    revalidatePath("/", "layout");
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof Doubt) return { ok: false, error: e.message, warning: true };
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0].message };
    throw e;
  }
}

const id = z.string().min(1).max(64);
const optional = (max: number) =>
  z.string().max(max, `Keep it under ${max} characters.`).transform((s) => s.trim() || null);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date.")
  .refine(realDate, "Enter a real date.");
const number = (label: string, comma: "thousands" | "decimal") =>
  z.string().max(30).transform((s, ctx) => {
    const n = parseEntry(s, comma);
    if (n === null || n > 1e9) {
      ctx.addIssue({ code: "custom", message: s.trim() ? `${label} should be a number.` : `Enter the ${label.toLowerCase()}.` });
      return z.NEVER;
    }
    return n;
  });

/* ---- Vehicles ---- */

const vehicleInput = z.object({
  name: z.string().trim().min(1, "Give the vehicle a name.").max(60, "Keep the name under 60 characters."),
  year: z.string().trim().refine((s) => !s || (/^\d{4}$/.test(s) && +s > 1885 && +s < 2100), "Enter a four-digit year.").transform((s) => (s ? Number(s) : null)),
  make: optional(60),
  model: optional(60),
  plate: optional(20),
  body: z.enum(BODIES),
  paint: z.enum(PAINTS),
  startDate: date,
  startOdometer: number("Odometer", "thousands"),
});
export type VehicleInput = z.input<typeof vehicleInput>;

export async function saveVehicle(vehicleId: string | null, input: VehicleInput, confirmed = false) {
  return run((userId) => {
    const v = vehicleInput.parse(input);
    const prefs = store.getPrefs(userId);
    const fields = { ...v, startOdometer: toMetres(v.startOdometer, prefs.distanceUnit) };
    if (vehicleId && !confirmed) {
      const events = store.eventsFor(userId, id.parse(vehicleId)).map((e) => ({ ...e, items: [] }));
      const odd = oddReadings({ ...fields, events }).find((o) => o.id === "start");
      if (odd) throw new Doubt(`The starting odometer doesn’t fit with ${formatDistance(odd.near.odometer, prefs)} on ${formatDate(odd.near.date)}. Check it and its date.`);
    }
    if (!vehicleId) return { id: store.createVehicle(userId, fields) };
    store.updateVehicle(userId, id.parse(vehicleId), fields);
    return { id: vehicleId };
  });
}

export async function setArchived(vehicleId: string, archived: boolean) {
  return run((userId) => (store.updateVehicle(userId, id.parse(vehicleId), { archived: z.boolean().parse(archived) }), {}));
}

export async function deleteVehicle(vehicleId: string) {
  return run((userId) => (store.deleteVehicle(userId, id.parse(vehicleId)), {}));
}

/* ---- Sharing ---- */

export async function createInvite(vehicleId: string) {
  return run((userId) => ({ token: store.createInvite(userId, id.parse(vehicleId)) }));
}

export async function cancelInvite(vehicleId: string, inviteId: string) {
  return run((userId) => (store.cancelInvite(userId, id.parse(vehicleId), id.parse(inviteId)), {}));
}

export async function acceptInvite(token: string) {
  return run((userId) => ({ vehicleId: store.acceptInvite(userId, id.parse(token)) }));
}

export async function removePerson(vehicleId: string, personId: string) {
  return run((userId) => (store.removePerson(userId, id.parse(vehicleId), id.parse(personId)), {}));
}

export async function leaveVehicle(vehicleId: string) {
  return run((userId) => (store.removePerson(userId, id.parse(vehicleId), userId), {}));
}

/* ---- Events ---- */

const eventInput = z.object({
  type: z.enum(["fuel", "service", "expense"]),
  date,
  odometer: z.string().max(30),
  vendor: optional(120),
  notes: optional(2000),
  volume: z.string().max(30),
  fullTank: z.boolean(),
  missedPrevious: z.boolean(),
  items: z
    .array(z.object({ categoryId: id, description: optional(200), cost: number("Cost", "thousands"), /** Money back, such as a refund or discount. */ back: z.boolean() }))
    .min(1, "Add at least one line.")
    .max(50),
  /** For each reminder that was offered, whether it was ticked. */
  reminders: z.record(id, z.boolean()),
  confirmed: z.boolean(),
});
export type EventInput = z.input<typeof eventInput>;

export async function saveEvent(vehicleId: string, eventId: string | null, input: EventInput): Promise<Result> {
  return run((userId) => {
    const vehicle = mustHaveVehicle(userId, id.parse(vehicleId));
    const e = eventInput.parse(input);
    const prefs = store.getPrefs(userId);
    const isFuel = e.type === "fuel";

    const odometer = e.odometer.trim() || isFuel
      ? toMetres(number("Odometer", "thousands").parse(e.odometer), prefs.distanceUnit)
      : null;
    const volume = isFuel ? toMillilitres(number("Fuel amount", "decimal").parse(e.volume), prefs.volumeUnit) : 0;
    if (isFuel && volume <= 0) throw new UserError("Enter the fuel amount.");

    const fuel = isFuel ? { volume, fullTank: e.fullTank, missedPrevious: e.missedPrevious } : null;
    const lines = isFuel ? e.items.slice(0, 1) : e.items;
    const credit = new Set(store.getCategories(userId, vehicleId).filter((c) => c.credit).map((c) => c.id));
    const items = lines.map((i) => ({
      categoryId: isFuel ? "fuel" : i.categoryId, description: i.description,
      // A category that's money coming in, such as a sale, is already counted that way.
      cost: i.back && !isFuel && !credit.has(i.categoryId) ? -toMilli(i.cost) : toMilli(i.cost),
    }));
    if (!e.confirmed) {
      const sum = (list: { cost: number }[]) => list.reduce((n, i) => n + i.cost, 0);
      const warnings = entryWarnings(
        { date: vehicle.startDate, odometer: vehicle.startOdometer },
        store.eventsFor(userId, vehicleId).map((o) => ({ id: o.id, date: o.date, odometer: o.odometer, fuel: o.fuel, cost: sum(o.items) })),
        { id: eventId ?? "new", date: e.date, odometer, fuel, cost: sum(items) },
        store.datesFor(userId)(), prefs,
      );
      if (warnings.length) throw new Doubt(warnings.join("\n"));
    }

    store.saveEvent(userId, vehicleId, eventId, {
      type: e.type, date: e.date, odometer, vendor: e.vendor, notes: e.notes,
      fuel, items,
      reminders: isFuel ? {} : e.reminders,
    });
    return {};
  });
}

export async function deleteEvent(vehicleId: string, eventId: string) {
  return run((userId) => (store.deleteEvent(userId, id.parse(vehicleId), id.parse(eventId)), {}));
}

/* ---- Recently deleted ---- */

export async function restore(kind: "entry" | "import" | "vehicle", vehicleId: string, itemId: string) {
  return run((userId) => {
    const work = { entry: store.restoreEvent, import: store.restoreImport, vehicle: store.restoreVehicle }[z.enum(["entry", "import", "vehicle"]).parse(kind)];
    work(userId, id.parse(vehicleId), id.parse(itemId));
    return {};
  });
}

/* ---- Reminders ---- */

const reminderInput = z.object({
  name: z.string().trim().min(1, "Say what the reminder is for.").max(60, "Keep the name under 60 characters.")
    .refine((s) => /[\p{L}\p{N}]/u.test(s), "Use some letters in the name."),
  everyDistance: z.string().max(30),
  everyMonths: z.string().trim().refine((s) => !s || (/^\d{1,3}$/.test(s) && +s >= 1 && +s <= 120), "Months should be a whole number from 1 to 120."),
  /** Null when the history already says when it was last done. */
  last: z.object({ date, odometer: z.string().max(30) }).nullable(),
});
export type ReminderInput = z.input<typeof reminderInput>;

export async function saveReminder(vehicleId: string, reminderId: string | null, input: ReminderInput) {
  return run((userId) => {
    const r = reminderInput.parse(input);
    const { distanceUnit } = store.getPrefs(userId);
    const distance = (label: string, s: string) => (s.trim() ? toMetres(number(label, "thousands").parse(s), distanceUnit) : null);
    const everyDistance = distance("Distance", r.everyDistance);
    if (everyDistance === 0) throw new UserError("The distance should be more than zero.");
    if (!everyDistance && !r.everyMonths) throw new UserError("Enter a distance, a number of months, or both.");
    // A day's grace, in case their time zone isn't known yet.
    if (r.last && r.last.date > addDays(store.datesFor(userId)(), 1)) throw new UserError("The last time can’t be in the future.");
    store.saveReminder(userId, id.parse(vehicleId), reminderId && id.parse(reminderId), {
      name: r.name, everyDistance, everyMonths: r.everyMonths ? Number(r.everyMonths) : null,
      lastDate: r.last?.date ?? null, lastOdometer: r.last ? distance("Odometer", r.last.odometer) : null,
    });
    return {};
  });
}

/** Starts a reminder over from today without logging anything. Gives back what it was, so it can be undone. */
export async function markReminderDone(vehicleId: string, reminderId: string) {
  return run((userId) => ({ before: store.setLastDone(userId, id.parse(vehicleId), id.parse(reminderId), { lastDate: store.datesFor(userId)(), lastOdometer: null }) }));
}

export async function unmarkReminderDone(vehicleId: string, reminderId: string, before: { lastDate: string | null; lastOdometer: number | null }) {
  return run((userId) => {
    store.setLastDone(userId, id.parse(vehicleId), id.parse(reminderId), z.object({ lastDate: date.nullable(), lastOdometer: z.number().int().nonnegative().max(1e13).nullable() }).parse(before));
    return {};
  });
}

export async function deleteReminder(vehicleId: string, reminderId: string) {
  return run((userId) => (store.deleteReminder(userId, id.parse(vehicleId), id.parse(reminderId)), {}));
}

/* ---- Import ---- */

const cell = z.string().max(5000).optional();
const importInput = z.object({
  fileName: z.string().max(200),
  options: z.object({
    dateFormat: z.enum(["ymd", "mdy", "dmy"]),
    decimal: z.enum([".", ","]),
    distanceUnit: z.enum(["mi", "km"]),
    volumeUnit: z.enum(["gal_us", "gal_uk", "l"]),
  }),
  rows: z.array(z.object(Object.fromEntries(FIELDS.map((f) => [f.key, cell])))).max(5000, "Import up to 5,000 rows at a time."),
  skipErrors: z.boolean(),
  skipDuplicates: z.boolean(),
});
export type ImportInput = z.input<typeof importInput>;

/** Reads the raw cells again here; the browser's preview is only a preview. */
export async function importCsv(vehicleId: string, input: ImportInput) {
  return run((userId) => {
    const { fileName, options, rows, skipErrors, skipDuplicates } = importInput.parse(input);
    const existing = new Set(store.eventKeys(userId, id.parse(vehicleId)));
    const cats = store.getCategories(userId, vehicleId);
    const good: ParsedRow[] = [];
    rows.forEach((raw, i) => {
      const r = parseRow(raw, options, cats);
      if (!r.ok) {
        if (!skipErrors) throw new UserError(`Row ${i + 2}: ${r.error}. Nothing was imported.`);
      } else good.push(r.row);
    });
    const visits = toVisits(good).filter((v) => !skipDuplicates || !isLogged(v, existing));
    if (!visits.length) throw new UserError("There are no rows to import.");
    store.importRows(userId, vehicleId, fileName, visits);
    return { count: visits.length };
  });
}

export async function undoImport(vehicleId: string, importId: string) {
  return run((userId) => (store.undoImport(userId, id.parse(vehicleId), id.parse(importId)), {}));
}

/* ---- Settings ---- */

const prefsInput = z.object({
  distanceUnit: z.enum(["mi", "km"]),
  volumeUnit: z.enum(["gal_us", "gal_uk", "l"]),
  currency: z.string().refine((c) => CURRENCIES.includes(c), "Pick a currency from the list."),
});

export async function savePrefs(input: z.input<typeof prefsInput>) {
  return run((userId) => (store.savePrefs(userId, prefsInput.parse(input)), {}));
}

export async function saveTimeZone(timeZone: string) {
  return run((userId) => (store.saveTimeZone(userId, z.string().max(64).refine(isTimeZone, "That time zone isn’t known.").parse(timeZone)), {}));
}

const categoryName = z.string().trim().min(1, "Give the category a name.").max(40, "Keep the name under 40 characters.");

export async function saveCategory(categoryId: string | null, name: string) {
  return run((userId) => (store.saveCategory(userId, categoryId && id.parse(categoryId), categoryName.parse(name)), {}));
}

export async function deleteCategory(categoryId: string) {
  return run((userId) => (store.deleteCategory(userId, id.parse(categoryId)), {}));
}
