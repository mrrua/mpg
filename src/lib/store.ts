import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { categories, eventItems, events, fuelDetails, imports, preferences, reminders, vehicleMembers, vehicles } from "@/db/schema";
import { mustHaveVehicle, UserError, vehiclesFor, type Vehicle } from "./access";
import { duplicateKey, type ParsedRow } from "./csv";
import type { MetricVehicle } from "./metrics";
import type { Reminder } from "./reminders";
import { DEFAULT_PREFS, type Prefs } from "./units";

/* ---- Preferences and categories ---- */

export function getPrefs(userId: string): Prefs {
  const row = db.select().from(preferences).where(eq(preferences.userId, userId)).get();
  return row ? { distanceUnit: row.distanceUnit, volumeUnit: row.volumeUnit, currency: row.currency } : DEFAULT_PREFS;
}

export function savePrefs(userId: string, p: Prefs) {
  db.insert(preferences).values({ userId, ...p }).onConflictDoUpdate({ target: preferences.userId, set: p }).run();
}

export type Category = typeof categories.$inferSelect;

export function getCategories(userId: string): Category[] {
  return db
    .select()
    .from(categories)
    .where(or(isNull(categories.userId), eq(categories.userId, userId)))
    .orderBy(asc(categories.sort), asc(categories.name))
    .all();
}

export function saveCategory(userId: string, id: string | null, name: string) {
  const clash = getCategories(userId).some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase());
  if (clash) throw new UserError(`You already have a category called ${name}.`);
  if (id) db.update(categories).set({ name }).where(and(eq(categories.id, id), eq(categories.userId, userId))).run();
  else db.insert(categories).values({ id: randomUUID(), userId, name }).run();
}

export function deleteCategory(userId: string, id: string) {
  const own = db.select().from(categories).where(and(eq(categories.id, id), eq(categories.userId, userId))).get();
  if (!own) throw new UserError("That category isn’t yours to delete.");
  const used = db.select({ n: count() }).from(eventItems).where(eq(eventItems.categoryId, id)).get()!.n;
  if (used) throw new UserError(`${own.name} is used on ${used} ${used === 1 ? "entry" : "entries"}. Move them to another category first.`);
  db.delete(categories).where(eq(categories.id, id)).run();
}

/* ---- Vehicles ---- */

export type VehicleFields = Pick<Vehicle, "name" | "year" | "make" | "model" | "plate" | "body" | "paint" | "startDate" | "startOdometer">;

export function createVehicle(userId: string, fields: VehicleFields): string {
  const id = randomUUID();
  db.transaction((tx) => {
    tx.insert(vehicles).values({ id, ...fields, createdAt: new Date() }).run();
    tx.insert(vehicleMembers).values({ vehicleId: id, userId, role: "owner" }).run();
  });
  return id;
}

export function updateVehicle(userId: string, vehicleId: string, fields: Partial<VehicleFields & { archived: boolean }>) {
  mustHaveVehicle(userId, vehicleId);
  db.update(vehicles).set(fields).where(eq(vehicles.id, vehicleId)).run();
}

export function deleteVehicle(userId: string, vehicleId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.delete(vehicles).where(eq(vehicles.id, vehicleId)).run();
}

export function deleteOwnedVehicles(userId: string) {
  const owned = db
    .select({ id: vehicleMembers.vehicleId })
    .from(vehicleMembers)
    .where(and(eq(vehicleMembers.userId, userId), eq(vehicleMembers.role, "owner")));
  db.delete(vehicles).where(inArray(vehicles.id, owned)).run();
}

/* ---- Events ---- */

export type EventItem = { id: string; categoryId: string; description: string | null; cost: number };
export type EventRecord = typeof events.$inferSelect & {
  fuel: { volume: number; fullTank: boolean; missedPrevious: boolean } | null;
  items: EventItem[];
};

function loadEvents(vehicleIds: string[]): EventRecord[] {
  if (!vehicleIds.length) return [];
  const rows = db
    .select()
    .from(events)
    .leftJoin(fuelDetails, eq(fuelDetails.eventId, events.id))
    .where(inArray(events.vehicleId, vehicleIds))
    .orderBy(desc(events.date), desc(events.odometer), desc(events.createdAt))
    .all();
  const items = db
    .select({ id: eventItems.id, eventId: eventItems.eventId, categoryId: eventItems.categoryId, description: eventItems.description, cost: eventItems.cost })
    .from(eventItems)
    .innerJoin(events, eq(events.id, eventItems.eventId))
    .where(inArray(events.vehicleId, vehicleIds))
    .all();
  const byEvent = Map.groupBy(items, (i) => i.eventId);
  return rows.map((r) => ({
    ...r.events,
    fuel: r.fuel_details && {
      volume: r.fuel_details.volume, fullTank: r.fuel_details.fullTank, missedPrevious: r.fuel_details.missedPrevious,
    },
    items: byEvent.get(r.events.id) ?? [],
  }));
}

/** Newest first. */
export function eventsFor(userId: string, vehicleId: string): EventRecord[] {
  mustHaveVehicle(userId, vehicleId);
  return loadEvents([vehicleId]);
}

export type EventFields = {
  type: "fuel" | "service" | "expense";
  date: string;
  odometer: number | null;
  vendor: string | null;
  notes: string | null;
  fuel: { volume: number; fullTank: boolean; missedPrevious: boolean } | null;
  items: { categoryId: string; description: string | null; cost: number }[];
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function insertEvent(tx: Tx, vehicleId: string, f: EventFields, id = randomUUID() as string, importId: string | null = null, createdAt = new Date()) {
  tx.insert(events)
    .values({ id, vehicleId, type: f.type, date: f.date, odometer: f.odometer, vendor: f.vendor, notes: f.notes, importId, createdAt })
    .run();
  if (f.fuel) tx.insert(fuelDetails).values({ eventId: id, ...f.fuel }).run();
  tx.insert(eventItems).values(f.items.map((i) => ({ id: randomUUID(), eventId: id, ...i }))).run();
}

function checkCategories(userId: string, ids: string[]) {
  const known = new Set(getCategories(userId).map((c) => c.id));
  if (!ids.every((id) => known.has(id))) throw new UserError("Pick a category from the list.");
}

export function saveEvent(userId: string, vehicleId: string, eventId: string | null, f: EventFields) {
  mustHaveVehicle(userId, vehicleId);
  checkCategories(userId, f.items.map((i) => i.categoryId));
  db.transaction((tx) => {
    if (!eventId) return insertEvent(tx, vehicleId, f);
    const old = tx.select().from(events).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId))).get();
    if (!old) throw new UserError("That entry was already deleted.");
    tx.delete(events).where(eq(events.id, eventId)).run();
    insertEvent(tx, vehicleId, f, eventId, old.importId, old.createdAt);
  });
}

export function deleteEvent(userId: string, vehicleId: string, eventId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.delete(events).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId))).run();
}

/* ---- Imports ---- */

export function importRows(userId: string, vehicleId: string, fileName: string, rows: ParsedRow[]) {
  mustHaveVehicle(userId, vehicleId);
  checkCategories(userId, rows.map((r) => r.categoryId));
  const importId = randomUUID();
  db.transaction((tx) => {
    tx.insert(imports).values({ id: importId, vehicleId, fileName, rowCount: rows.length, createdAt: new Date() }).run();
    for (const r of rows)
      insertEvent(
        tx,
        vehicleId,
        {
          type: r.type, date: r.date, odometer: r.odometer, vendor: r.vendor, notes: r.notes,
          fuel: r.volume === null ? null : { volume: r.volume, fullTank: r.fullTank, missedPrevious: r.missedPrevious },
          items: [{ categoryId: r.categoryId, description: r.description, cost: r.cost }],
        },
        undefined,
        importId,
      );
  });
}

/** What's already logged, in the form the import uses to spot duplicates. */
export const eventKeys = (userId: string, vehicleId: string) =>
  eventsFor(userId, vehicleId).map((e) => duplicateKey({ date: e.date, odometer: e.odometer, cost: e.items.reduce((n, i) => n + i.cost, 0) }));

export function importsFor(userId: string, vehicleId: string) {
  mustHaveVehicle(userId, vehicleId);
  return db.select().from(imports).where(eq(imports.vehicleId, vehicleId)).orderBy(desc(imports.createdAt)).all();
}

/** Events hang off the import, so removing it removes them. */
export function undoImport(userId: string, vehicleId: string, importId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.delete(imports).where(and(eq(imports.id, importId), eq(imports.vehicleId, vehicleId))).run();
}

/* ---- Reminders ---- */

export type ReminderFields = Omit<Reminder, "id" | "createdOn">;

export function saveReminder(userId: string, vehicleId: string, reminderId: string | null, f: ReminderFields) {
  mustHaveVehicle(userId, vehicleId);
  if (!reminderId) return void db.insert(reminders).values({ id: randomUUID(), vehicleId, ...f, createdAt: new Date() }).run();
  const { changes } = db.update(reminders).set(f).where(and(eq(reminders.id, reminderId), eq(reminders.vehicleId, vehicleId))).run();
  if (!changes) throw new UserError("That reminder was already deleted.");
}

export function deleteReminder(userId: string, vehicleId: string, reminderId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.delete(reminders).where(and(eq(reminders.id, reminderId), eq(reminders.vehicleId, vehicleId))).run();
}

/* ---- For the calculations ---- */

export type GarageVehicle = Vehicle & { metric: MetricVehicle; events: EventRecord[]; reminders: Reminder[] };

export function garageFor(userId: string): GarageVehicle[] {
  const list = vehiclesFor(userId);
  const credit = new Set(getCategories(userId).filter((c) => c.credit).map((c) => c.id));
  const byVehicle = Map.groupBy(loadEvents(list.map((v) => v.id)), (e) => e.vehicleId);
  const due = Map.groupBy(
    db.select().from(reminders).where(inArray(reminders.vehicleId, list.map((v) => v.id))).orderBy(asc(reminders.createdAt)).all(),
    (r) => r.vehicleId,
  );
  return list.map((v) => {
    const own = byVehicle.get(v.id) ?? [];
    return {
      ...v,
      events: own,
      reminders: (due.get(v.id) ?? []).map(({ vehicleId: _, createdAt, ...r }) => ({ ...r, createdOn: createdAt.toISOString().slice(0, 10) })),
      metric: {
        startDate: v.startDate,
        startOdometer: v.startOdometer,
        events: own.map((e) => ({
          id: e.id, date: e.date, odometer: e.odometer, fuel: e.fuel,
          items: e.items.map((i) => ({ categoryId: i.categoryId, cost: i.cost, credit: credit.has(i.categoryId) })),
        })),
      },
    };
  });
}

export const defaultFilter = (cats: Category[]) => new Set(cats.filter((c) => c.onByDefault).map((c) => c.id));
