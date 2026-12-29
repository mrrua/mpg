import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, inArray, isNull, lte, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { categories, eventItems, events, fuelDetails, imports, invites, preferences, reminders, user, vehicleMembers, vehicles } from "@/db/schema";
import { mustHaveVehicle, mustOwnVehicle, UserError, vehiclesFor, type Role, type Vehicle } from "./access";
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

/** The built-in categories, this person's own, then any that others used on a shared car.
 * Given a car, only that car counts: someone else's category never spreads to a car they aren't on. */
export function getCategories(userId: string, vehicleId?: string): Category[] {
  const cars = vehicleId
    ? [mustHaveVehicle(userId, vehicleId).id]
    : db.select({ id: vehicleMembers.vehicleId }).from(vehicleMembers).where(eq(vehicleMembers.userId, userId));
  const used = db
    .select({ id: eventItems.categoryId })
    .from(eventItems)
    .innerJoin(events, eq(events.id, eventItems.eventId))
    .where(inArray(events.vehicleId, cars));
  const rows = db
    .select()
    .from(categories)
    .where(or(isNull(categories.userId), eq(categories.userId, userId), inArray(categories.id, used)))
    .orderBy(asc(categories.sort), asc(categories.name))
    .all();
  const others = (c: Category) => Number(!!c.userId && c.userId !== userId);
  return rows.sort((a, b) => others(a) - others(b));
}

const ownCategories = (cats: Category[], userId: string) => cats.filter((c) => !c.userId || c.userId === userId);

export function saveCategory(userId: string, id: string | null, name: string) {
  const clash = ownCategories(getCategories(userId), userId).some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase());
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
  mustOwnVehicle(userId, vehicleId);
  db.update(vehicles).set(fields).where(eq(vehicles.id, vehicleId)).run();
}

export function deleteVehicle(userId: string, vehicleId: string) {
  mustOwnVehicle(userId, vehicleId);
  db.delete(vehicles).where(eq(vehicles.id, vehicleId)).run();
}

/** Before an account goes: its own cars are deleted, and cars shared with it stay whole for the others. */
export function deleteUserCars(userId: string) {
  db.transaction((tx) => {
    for (const v of vehiclesFor(userId)) {
      if (v.role === "owner") tx.delete(vehicles).where(eq(vehicles.id, v.id)).run();
      else leave(tx, v.id, userId);
    }
  });
}

/* ---- Sharing ---- */

export type Person = { id: string; name: string; role: Role };

function peopleOn(vehicleIds: string[]) {
  const rows = db
    .select({ vehicleId: vehicleMembers.vehicleId, id: user.id, name: user.name, role: vehicleMembers.role })
    .from(vehicleMembers)
    .innerJoin(user, eq(user.id, vehicleMembers.userId))
    .where(inArray(vehicleMembers.vehicleId, vehicleIds))
    .orderBy(desc(vehicleMembers.role), asc(user.name)) // Owner first.
    .all();
  return Map.groupBy(rows, (r) => r.vehicleId);
}

export function peopleFor(userId: string, vehicleId: string): Person[] {
  mustHaveVehicle(userId, vehicleId);
  return (peopleOn([vehicleId]).get(vehicleId) ?? []).map(({ id, name, role }) => ({ id, name, role }));
}

const INVITE_DAYS = 7;
const MOST_PEOPLE = 10;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Returns the link's secret, which can't be read back later. */
export function createInvite(userId: string, vehicleId: string): string {
  mustOwnVehicle(userId, vehicleId);
  db.delete(invites).where(lte(invites.expiresAt, new Date())).run();
  if (peopleFor(userId, vehicleId).length + invitesFor(userId, vehicleId).length >= MOST_PEOPLE)
    throw new UserError(`A car can have up to ${MOST_PEOPLE} people, counting unused links.`);
  const token = randomBytes(24).toString("base64url");
  db.insert(invites).values({ id: randomUUID(), tokenHash: hash(token), vehicleId, invitedBy: userId, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) }).run();
  return token;
}

export function invitesFor(userId: string, vehicleId: string) {
  mustOwnVehicle(userId, vehicleId);
  return db.select({ id: invites.id, expiresAt: invites.expiresAt }).from(invites)
    .where(and(eq(invites.vehicleId, vehicleId), gt(invites.expiresAt, new Date()))).orderBy(asc(invites.expiresAt)).all();
}

export function cancelInvite(userId: string, vehicleId: string, inviteId: string) {
  mustOwnVehicle(userId, vehicleId);
  db.delete(invites).where(and(eq(invites.id, inviteId), eq(invites.vehicleId, vehicleId))).run();
}

/** What someone holding the link sees before they join. Works without an account. */
export function readInvite(token: string) {
  return db
    .select({ vehicleId: vehicles.id, name: vehicles.name, body: vehicles.body, paint: vehicles.paint, from: user.name, ownerId: invites.invitedBy })
    .from(invites)
    .innerJoin(vehicles, eq(vehicles.id, invites.vehicleId))
    .innerJoin(user, eq(user.id, invites.invitedBy))
    .where(and(eq(invites.tokenHash, hash(token)), gt(invites.expiresAt, new Date())))
    .get() ?? null;
}

/** Joins the car and uses up the link. Someone already on the car leaves the link unused. */
export function acceptInvite(userId: string, token: string): string {
  const invite = readInvite(token);
  if (!invite) throw new UserError("This link has expired or was already used. Ask for a new one.");
  if (vehiclesFor(userId).some((v) => v.id === invite.vehicleId)) return invite.vehicleId;
  db.transaction((tx) => {
    tx.delete(invites).where(eq(invites.tokenHash, hash(token))).run();
    tx.insert(vehicleMembers).values({ vehicleId: invite.vehicleId, userId, role: "driver" }).run();
  });
  return invite.vehicleId;
}

/** The owner can remove anyone else, and anyone else can remove themselves. */
export function removePerson(userId: string, vehicleId: string, personId: string) {
  if (personId === userId) {
    if (mustHaveVehicle(userId, vehicleId).role === "owner") throw new UserError("You own this car, so you can’t leave it.");
  } else mustOwnVehicle(userId, vehicleId);
  db.transaction((tx) => leave(tx, vehicleId, personId));
}

/** Takes someone off a car. Entries they filed under their own categories move to the owner's copy, so nothing on the car depends on them. */
function leave(tx: Tx, vehicleId: string, personId: string) {
  const gone = tx.delete(vehicleMembers).where(and(eq(vehicleMembers.vehicleId, vehicleId), eq(vehicleMembers.userId, personId), ne(vehicleMembers.role, "owner"))).run();
  if (!gone.changes) return;
  const owner = tx.select({ id: vehicleMembers.userId }).from(vehicleMembers).where(and(eq(vehicleMembers.vehicleId, vehicleId), eq(vehicleMembers.role, "owner"))).get()!;
  const theirs = tx
    .selectDistinct({ id: categories.id, name: categories.name })
    .from(categories)
    .innerJoin(eventItems, eq(eventItems.categoryId, categories.id))
    .innerJoin(events, eq(events.id, eventItems.eventId))
    .where(and(eq(events.vehicleId, vehicleId), eq(categories.userId, personId)))
    .all();
  for (const c of theirs) {
    const same = tx.select().from(categories).where(or(isNull(categories.userId), eq(categories.userId, owner.id))).all().find((o) => o.name.toLowerCase() === c.name.toLowerCase());
    const id = same?.id ?? randomUUID();
    if (!same) tx.insert(categories).values({ id, userId: owner.id, name: c.name }).run();
    tx.update(eventItems).set({ categoryId: id })
      .where(and(eq(eventItems.categoryId, c.id), inArray(eventItems.eventId, tx.select({ id: events.id }).from(events).where(eq(events.vehicleId, vehicleId)))))
      .run();
  }
}

/* ---- Events ---- */

export type EventItem = { id: string; categoryId: string; description: string | null; cost: number };
export type EventRecord = typeof events.$inferSelect & {
  fuel: { volume: number; fullTank: boolean; missedPrevious: boolean } | null;
  items: EventItem[];
  /** The name of whoever logged it, while they have an account. */
  by: string | null;
};

function loadEvents(vehicleIds: string[]): EventRecord[] {
  if (!vehicleIds.length) return [];
  const rows = db
    .select({ events, fuel_details: fuelDetails, by: user.name })
    .from(events)
    .leftJoin(fuelDetails, eq(fuelDetails.eventId, events.id))
    .leftJoin(user, eq(user.id, events.createdBy))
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
    by: r.by,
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

function insertEvent(tx: Tx, vehicleId: string, createdBy: string | null, f: EventFields, id = randomUUID() as string, importId: string | null = null, createdAt = new Date()) {
  tx.insert(events)
    .values({ id, vehicleId, type: f.type, date: f.date, odometer: f.odometer, vendor: f.vendor, notes: f.notes, createdBy, importId, createdAt })
    .run();
  if (f.fuel) tx.insert(fuelDetails).values({ eventId: id, ...f.fuel }).run();
  tx.insert(eventItems).values(f.items.map((i) => ({ id: randomUUID(), eventId: id, ...i }))).run();
}

function checkCategories(userId: string, vehicleId: string, ids: string[]) {
  const known = new Set(getCategories(userId, vehicleId).map((c) => c.id));
  if (!ids.every((id) => known.has(id))) throw new UserError("Pick a category from the list.");
}

export function saveEvent(userId: string, vehicleId: string, eventId: string | null, f: EventFields) {
  mustHaveVehicle(userId, vehicleId);
  checkCategories(userId, vehicleId, f.items.map((i) => i.categoryId));
  db.transaction((tx) => {
    if (!eventId) return insertEvent(tx, vehicleId, userId, f);
    const old = tx.select().from(events).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId))).get();
    if (!old) throw new UserError("That entry was already deleted.");
    tx.delete(events).where(eq(events.id, eventId)).run();
    insertEvent(tx, vehicleId, old.createdBy, f, eventId, old.importId, old.createdAt);
  });
}

export function deleteEvent(userId: string, vehicleId: string, eventId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.delete(events).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId))).run();
}

/* ---- Imports ---- */

export function importRows(userId: string, vehicleId: string, fileName: string, rows: ParsedRow[]) {
  mustHaveVehicle(userId, vehicleId);
  checkCategories(userId, vehicleId, rows.map((r) => r.categoryId));
  const importId = randomUUID();
  db.transaction((tx) => {
    tx.insert(imports).values({ id: importId, vehicleId, fileName, rowCount: rows.length, createdAt: new Date() }).run();
    for (const r of rows)
      insertEvent(
        tx,
        vehicleId,
        userId,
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

export type GarageVehicle = Vehicle & { metric: MetricVehicle; events: EventRecord[]; reminders: Reminder[]; people: Person[] };

export function garageFor(userId: string): GarageVehicle[] {
  const list = vehiclesFor(userId);
  const credit = new Set(getCategories(userId).filter((c) => c.credit).map((c) => c.id));
  const byVehicle = Map.groupBy(loadEvents(list.map((v) => v.id)), (e) => e.vehicleId);
  const due = Map.groupBy(
    db.select().from(reminders).where(inArray(reminders.vehicleId, list.map((v) => v.id))).orderBy(asc(reminders.createdAt)).all(),
    (r) => r.vehicleId,
  );
  const people = peopleOn(list.map((v) => v.id));
  return list.map((v) => {
    const own = byVehicle.get(v.id) ?? [];
    return {
      ...v,
      events: own,
      people: people.get(v.id) ?? [],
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
