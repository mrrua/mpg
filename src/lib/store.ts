import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db } from "@/db";
import { categories, eventItems, events, fuelDetails, imports, invites, preferences, reminderEntries, reminders, user, vehicleMembers, vehicles } from "@/db/schema";
import { mustHaveVehicle, mustOwnVehicle, UserError, vehiclesFor, type Role, type Vehicle } from "./access";
import { loggedKeys, type Visit } from "./csv";
import type { MetricVehicle } from "./metrics";
import { mentions, type Reminder } from "./reminders";
import { dateIn } from "./today";
import { DEFAULT_PREFS, type Prefs } from "./units";

/* ---- Preferences and categories ---- */

export function getPrefs(userId: string): Prefs {
  const row = db.select().from(preferences).where(eq(preferences.userId, userId)).get();
  return row ? { distanceUnit: row.distanceUnit, volumeUnit: row.volumeUnit, currency: row.currency } : DEFAULT_PREFS;
}

export function savePrefs(userId: string, p: Prefs) {
  db.insert(preferences).values({ userId, ...p }).onConflictDoUpdate({ target: preferences.userId, set: p }).run();
}

export const timeZoneOf = (userId: string) => db.select({ zone: preferences.timeZone }).from(preferences).where(eq(preferences.userId, userId)).get()?.zone ?? null;

export function saveTimeZone(userId: string, timeZone: string) {
  db.insert(preferences).values({ userId, timeZone }).onConflictDoUpdate({ target: preferences.userId, set: { timeZone } }).run();
}

/** Turns a moment into this person's own date. Called without one, it's today. */
export function datesFor(userId: string) {
  const zone = timeZoneOf(userId);
  return (at = new Date()) => dateIn(zone, at);
}

export type Category = typeof categories.$inferSelect;

/** The built-in categories, this person's own, then any that others used on a shared car.
 * Given a car, only that car counts: someone else's category never spreads to a car they aren't on. */
export function getCategories(userId: string, vehicleId?: string): Category[] {
  const cars = vehicleId
    ? [mustHaveVehicle(userId, vehicleId).id]
    : vehiclesFor(userId).map((v) => v.id);
  const used = db
    .select({ id: eventItems.categoryId })
    .from(eventItems)
    .innerJoin(events, eq(events.id, eventItems.eventId))
    .where(and(inArray(events.vehicleId, cars), isNull(events.deletedAt)));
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
  const uses = db.select({ n: count(), live: count(sql`CASE WHEN ${events.deletedAt} IS NULL AND ${vehicles.deletedAt} IS NULL THEN 1 END`) }).from(eventItems).innerJoin(events, eq(events.id, eventItems.eventId)).innerJoin(vehicles, eq(vehicles.id, events.vehicleId))
    .where(eq(eventItems.categoryId, id)).get()!;
  const used = uses.live;
  if (uses.n && !used) throw new UserError(`${own.name} is used on something you deleted lately, which can still be brought back. Try again in 30 days.`);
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
  db.transaction((tx) => {
    tx.delete(invites).where(eq(invites.vehicleId, vehicleId)).run();
    tx.update(vehicles).set({ deletedAt: new Date() }).where(eq(vehicles.id, vehicleId)).run();
  });
}

/** Before an account goes: its own cars are deleted for good, lately deleted ones too, and cars shared with it stay whole for the others. */
export function deleteUserCars(userId: string) {
  db.transaction((tx) => {
    for (const v of tx.select({ id: vehicleMembers.vehicleId, role: vehicleMembers.role }).from(vehicleMembers).where(eq(vehicleMembers.userId, userId)).all()) {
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
    .where(and(eq(invites.tokenHash, hash(token)), gt(invites.expiresAt, new Date()), isNull(vehicles.deletedAt)))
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
  /** The name of whoever changed it last, if anyone did. */
  changedBy: string | null;
  /** What the person said about each reminder when saving it: done then, or not. */
  reminders: Record<string, boolean>;
};
const changer = alias(user, "changer");

function loadEvents(vehicleIds: string[]): EventRecord[] {
  if (!vehicleIds.length) return [];
  const rows = db
    .select({ events, fuel_details: fuelDetails, by: user.name, changedBy: changer.name })
    .from(events)
    .leftJoin(fuelDetails, eq(fuelDetails.eventId, events.id))
    .leftJoin(user, eq(user.id, events.createdBy))
    .leftJoin(changer, eq(changer.id, events.updatedBy))
    .where(and(inArray(events.vehicleId, vehicleIds), isNull(events.deletedAt)))
    .orderBy(desc(events.date), desc(events.odometer), desc(events.createdAt))
    .all();
  const items = db
    .select({ id: eventItems.id, eventId: eventItems.eventId, categoryId: eventItems.categoryId, description: eventItems.description, cost: eventItems.cost })
    .from(eventItems)
    .innerJoin(events, eq(events.id, eventItems.eventId))
    .where(and(inArray(events.vehicleId, vehicleIds), isNull(events.deletedAt)))
    .all();
  const byEvent = Map.groupBy(items, (i) => i.eventId);
  const said = Map.groupBy(
    db.select({ eventId: reminderEntries.eventId, id: reminderEntries.reminderId, done: reminderEntries.done }).from(reminderEntries)
      .innerJoin(events, eq(events.id, reminderEntries.eventId)).where(inArray(events.vehicleId, vehicleIds)).all(),
    (r) => r.eventId,
  );
  return rows.map((r) => ({
    ...r.events,
    fuel: r.fuel_details && {
      volume: r.fuel_details.volume, fullTank: r.fuel_details.fullTank, missedPrevious: r.fuel_details.missedPrevious,
    },
    items: byEvent.get(r.events.id) ?? [],
    by: r.by,
    changedBy: r.changedBy,
    reminders: Object.fromEntries((said.get(r.events.id) ?? []).map((s) => [s.id, s.done])),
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
  /** A cost below zero is money back. */
  items: { categoryId: string; description: string | null; cost: number }[];
  /** Ticked or not, for each reminder that was offered. */
  reminders?: Record<string, boolean>;
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function insertEvent(tx: Tx, vehicleId: string, createdBy: string | null, f: EventFields, id = randomUUID() as string, importId: string | null = null, createdAt = new Date()) {
  tx.insert(events)
    .values({ id, vehicleId, type: f.type, date: f.date, odometer: f.odometer, vendor: f.vendor, notes: f.notes, createdBy, importId, createdAt })
    .run();
  if (f.fuel) tx.insert(fuelDetails).values({ eventId: id, ...f.fuel }).run();
  tx.insert(eventItems).values(f.items.map((i) => ({ id: randomUUID(), eventId: id, ...i }))).run();
  // An unticked one is only worth keeping when the words would say otherwise. Ids from elsewhere are passed over.
  const said = tx.select().from(reminders).where(eq(reminders.vehicleId, vehicleId)).all().flatMap(({ id: reminderId, name }) => {
    const done = f.reminders?.[reminderId];
    return done || (done === false && f.items.some((i) => i.description && mentions(i.description, name))) ? [{ reminderId, eventId: id, done }] : [];
  });
  if (said.length) tx.insert(reminderEntries).values(said).run();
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
    const old = tx.select().from(events).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId), isNull(events.deletedAt))).get();
    if (!old) throw new UserError("That entry was already deleted.");
    tx.delete(events).where(eq(events.id, eventId)).run();
    insertEvent(tx, vehicleId, old.createdBy, f, eventId, old.importId, old.createdAt);
    tx.update(events).set({ updatedBy: userId, updatedAt: new Date() }).where(eq(events.id, eventId)).run();
  });
}

export function deleteEvent(userId: string, vehicleId: string, eventId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.update(events).set({ deletedAt: new Date(), deletedBy: userId }).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId), isNull(events.deletedAt))).run();
}

/* ---- Imports ---- */

export function importRows(userId: string, vehicleId: string, fileName: string, visits: Visit[]) {
  mustHaveVehicle(userId, vehicleId);
  checkCategories(userId, vehicleId, visits.flatMap((v) => v.items.map((i) => i.categoryId)));
  const importId = randomUUID();
  db.transaction((tx) => {
    tx.insert(imports).values({ id: importId, vehicleId, fileName, rowCount: visits.length, createdAt: new Date() }).run();
    for (const r of visits)
      insertEvent(
        tx,
        vehicleId,
        userId,
        {
          type: r.type, date: r.date, odometer: r.odometer, vendor: r.vendor, notes: r.notes,
          fuel: r.volume === null ? null : { volume: r.volume, fullTank: r.fullTank, missedPrevious: r.missedPrevious },
          items: r.items.map(({ categoryId, description, cost }) => ({ categoryId, description, cost })),
        },
        undefined,
        importId,
      );
  });
}

/** What's already logged, in the form the import uses to spot duplicates. */
export const eventKeys = (userId: string, vehicleId: string) =>
  eventsFor(userId, vehicleId).flatMap(loggedKeys);

export function importsFor(userId: string, vehicleId: string) {
  mustHaveVehicle(userId, vehicleId);
  return db.select().from(imports).where(and(eq(imports.vehicleId, vehicleId), isNull(imports.deletedAt))).orderBy(desc(imports.createdAt)).all();
}

/** Takes its entries with it. Any deleted one by one before keep their own date, so they don't come back with it. */
export function undoImport(userId: string, vehicleId: string, importId: string) {
  mustHaveVehicle(userId, vehicleId);
  const gone = { deletedAt: new Date(), deletedBy: userId };
  db.transaction((tx) => {
    const { changes } = tx.update(imports).set(gone).where(and(eq(imports.id, importId), eq(imports.vehicleId, vehicleId), isNull(imports.deletedAt))).run();
    if (changes) tx.update(events).set(gone).where(and(eq(events.importId, importId), isNull(events.deletedAt))).run();
  });
}

/* ---- Recently deleted ---- */

export const KEPT_DAYS = 30;
const keptSince = () => new Date(Date.now() - KEPT_DAYS * 86_400_000);

export type Deleted =
  | { kind: "vehicle"; id: string; vehicleId: string; car: string; at: Date; by: null }
  | { kind: "import"; id: string; vehicleId: string; car: string; at: Date; by: string | null; fileName: string; entries: number }
  | { kind: "entry"; id: string; vehicleId: string; car: string; at: Date; by: string | null; type: EventFields["type"]; date: string; items: { categoryId: string; description: string | null; cost: number }[] };

/** What this person could bring back, newest first. Entries that went with a whole import are counted under it. */
export function deletedFor(userId: string): Deleted[] {
  const since = keptSince();
  const cars = db.select({ id: vehicles.id, name: vehicles.name, at: vehicles.deletedAt }).from(vehicles).innerJoin(vehicleMembers, eq(vehicleMembers.vehicleId, vehicles.id))
    .where(and(eq(vehicleMembers.userId, userId), eq(vehicleMembers.role, "owner"), gt(vehicles.deletedAt, since))).all();
  const mine = new Map(vehiclesFor(userId).map((v) => [v.id, v.name]));
  const ids = [...mine.keys()];
  const files = db.select({ i: imports, by: user.name }).from(imports).leftJoin(user, eq(user.id, imports.deletedBy))
    .where(and(inArray(imports.vehicleId, ids), gt(imports.deletedAt, since))).all();
  const batch = new Map(files.map(({ i }) => [i.id, { at: i.deletedAt!.getTime(), n: 0 }]));
  const gone = db.select({ e: events, by: user.name }).from(events).leftJoin(user, eq(user.id, events.deletedBy))
    .where(and(inArray(events.vehicleId, ids), gt(events.deletedAt, since))).all()
    .filter(({ e }) => {
      const b = e.importId ? batch.get(e.importId) : undefined;
      if (b?.at !== e.deletedAt!.getTime()) return true;
      b.n++;
      return false;
    });
  const items = Map.groupBy(
    db.select({ eventId: eventItems.eventId, categoryId: eventItems.categoryId, description: eventItems.description, cost: eventItems.cost }).from(eventItems)
      .innerJoin(events, eq(events.id, eventItems.eventId)).where(and(inArray(events.vehicleId, ids), isNotNull(events.deletedAt))).all(),
    (i) => i.eventId,
  );
  return [
    ...cars.map((c) => ({ kind: "vehicle" as const, id: c.id, vehicleId: c.id, car: c.name, at: c.at!, by: null })),
    ...files.map(({ i, by }) => ({ kind: "import" as const, id: i.id, vehicleId: i.vehicleId, car: mine.get(i.vehicleId)!, at: i.deletedAt!, by, fileName: i.fileName, entries: batch.get(i.id)!.n })),
    ...gone.map(({ e, by }) => ({ kind: "entry" as const, id: e.id, vehicleId: e.vehicleId, car: mine.get(e.vehicleId)!, at: e.deletedAt!, by, type: e.type, date: e.date, items: items.get(e.id) ?? [] })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}

const TOO_LATE = "That can’t be brought back any more.";

export function restoreEvent(userId: string, vehicleId: string, eventId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.transaction((tx) => {
    const e = tx.select().from(events).where(and(eq(events.id, eventId), eq(events.vehicleId, vehicleId))).get();
    if (e && !e.deletedAt) return; // Someone else got there first.
    if (!e || e.deletedAt! <= keptSince()) throw new UserError(TOO_LATE);
    // Its import may be gone too. On its own now, it isn't removed for good along with that.
    const undone = e.importId && tx.select({ at: imports.deletedAt }).from(imports).where(eq(imports.id, e.importId)).get()?.at;
    tx.update(events).set({ deletedAt: null, deletedBy: null, ...(undone && { importId: null }) }).where(eq(events.id, eventId)).run();
  });
}

export function restoreImport(userId: string, vehicleId: string, importId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.transaction((tx) => {
    const i = tx.select().from(imports).where(and(eq(imports.id, importId), eq(imports.vehicleId, vehicleId))).get();
    if (i && !i.deletedAt) return;
    if (!i || i.deletedAt! <= keptSince()) throw new UserError(TOO_LATE);
    tx.update(events).set({ deletedAt: null, deletedBy: null }).where(and(eq(events.importId, importId), eq(events.deletedAt, i.deletedAt!))).run();
    tx.update(imports).set({ deletedAt: null, deletedBy: null }).where(eq(imports.id, importId)).run();
  });
}

/** Only its owner can, and everyone who was on it gets it back. */
export function restoreVehicle(userId: string, vehicleId: string) {
  const v = db.select({ at: vehicles.deletedAt }).from(vehicles).innerJoin(vehicleMembers, eq(vehicleMembers.vehicleId, vehicles.id))
    .where(and(eq(vehicles.id, vehicleId), eq(vehicleMembers.userId, userId), eq(vehicleMembers.role, "owner"))).get();
  if (v && !v.at) return;
  if (!v || v.at! <= keptSince()) throw new UserError(TOO_LATE);
  db.update(vehicles).set({ deletedAt: null }).where(eq(vehicles.id, vehicleId)).run();
}

/* ---- Reminders ---- */

export type ReminderFields = Omit<Reminder, "id" | "createdOn">;

export function saveReminder(userId: string, vehicleId: string, reminderId: string | null, f: ReminderFields) {
  mustHaveVehicle(userId, vehicleId);
  if (!reminderId) return void db.insert(reminders).values({ id: randomUUID(), vehicleId, ...f, createdAt: new Date() }).run();
  const { changes } = db.update(reminders).set(f).where(and(eq(reminders.id, reminderId), eq(reminders.vehicleId, vehicleId))).run();
  if (!changes) throw new UserError("That reminder was already deleted.");
}

/** Sets when it was last done and returns what was there. */
export function setLastDone(userId: string, vehicleId: string, reminderId: string, last: Pick<Reminder, "lastDate" | "lastOdometer">) {
  mustHaveVehicle(userId, vehicleId);
  const here = and(eq(reminders.id, reminderId), eq(reminders.vehicleId, vehicleId));
  const before = db.select({ lastDate: reminders.lastDate, lastOdometer: reminders.lastOdometer }).from(reminders).where(here).get();
  if (!before) throw new UserError("That reminder was already deleted.");
  db.update(reminders).set(last).where(here).run();
  return before;
}

export function deleteReminder(userId: string, vehicleId: string, reminderId: string) {
  mustHaveVehicle(userId, vehicleId);
  db.delete(reminders).where(and(eq(reminders.id, reminderId), eq(reminders.vehicleId, vehicleId))).run();
}

/* ---- For the calculations ---- */

export type GarageVehicle = Vehicle & { metric: MetricVehicle; events: EventRecord[]; reminders: Reminder[]; people: Person[] };

export function garageFor(userId: string): GarageVehicle[] {
  const list = vehiclesFor(userId);
  const dateOf = datesFor(userId);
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
      reminders: (due.get(v.id) ?? []).map(({ vehicleId: _, createdAt, ...r }) => ({ ...r, createdOn: dateOf(createdAt) })),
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
