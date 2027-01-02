import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

// A throwaway database, set before anything opens it.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mpg-test-"));
process.env.CARAVELA_DATA = dir;

type Store = typeof import("@/lib/store");
type Access = typeof import("@/lib/access");
let store: Store;
let access: Access;
let car: string;
const base = { name: "Truck", year: null, make: null, model: null, plate: null, body: "pickup", paint: "red", startDate: "2026-01-01", startOdometer: 0 };
const repair = { type: "service" as const, date: "2026-01-02", odometer: null, vendor: null, notes: null, fuel: null, items: [{ categoryId: "repair", description: "Belt", cost: 1000 }] };
const oil = { name: "Oil change", everyDistance: 8000000, everyMonths: 6, lastDate: null, lastOdometer: null };

beforeAll(async () => {
  (await import("../../scripts/migrate.mjs" as string)).runMigrations();
  store = await import("@/lib/store");
  access = await import("@/lib/access");
  const { db } = await import("@/db");
  const { user } = await import("@/db/schema");
  const now = new Date();
  for (const id of ["ann", "bob", "cat"]) db.insert(user).values({ id, name: id, email: `${id}@example.com`, createdAt: now, updatedAt: now }).run();
  car = store.createVehicle("ann", base);
  store.saveEvent("ann", car, null, repair);
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

test("one person can't see or change another's car", () => {
  const [event] = store.eventsFor("ann", car);
  expect(access.vehicleFor("bob", car)).toBeNull();
  expect(store.garageFor("bob")).toEqual([]);
  for (const attempt of [
    () => store.eventsFor("bob", car),
    () => store.saveEvent("bob", car, null, repair),
    () => store.saveEvent("bob", car, event.id, repair),
    () => store.deleteEvent("bob", car, event.id),
    () => store.updateVehicle("bob", car, { name: "Mine" }),
    () => store.deleteVehicle("bob", car),
    () => store.importRows("bob", car, "x.csv", []),
    () => store.importsFor("bob", car),
    () => store.undoImport("bob", car, "x"),
    () => store.saveReminder("bob", car, null, oil),
    () => store.deleteReminder("bob", car, "x"),
  ]) expect(attempt).toThrow(access.UserError);
});

test("an entry can't be reached through a different car", () => {
  const bobs = store.createVehicle("bob", base);
  const [event] = store.eventsFor("ann", car);
  store.deleteEvent("bob", bobs, event.id);
  expect(() => store.saveEvent("bob", bobs, event.id, repair)).toThrow(access.UserError);
  expect(store.eventsFor("ann", car)).toHaveLength(1);
});

test("a reminder can't be reached through a different car", () => {
  store.saveReminder("ann", car, null, oil);
  const mine = () => store.garageFor("ann")[0].reminders;
  expect(mine()).toMatchObject([oil]);
  const bobs = store.garageFor("bob")[0].id;
  expect(() => store.saveReminder("bob", bobs, mine()[0].id, { ...oil, name: "Mine" })).toThrow(access.UserError);
  store.deleteReminder("bob", bobs, mine()[0].id);
  expect(mine()).toMatchObject([oil]);
  store.saveReminder("ann", car, mine()[0].id, { ...oil, name: "Oil" });
  expect(mine()[0].name).toBe("Oil");
  store.deleteReminder("ann", car, mine()[0].id);
  expect(mine()).toEqual([]);
});

test("private categories stay private, and can't be deleted while used", () => {
  store.saveCategory("bob", null, "Detailing");
  const c = store.getCategories("bob").find((x) => x.name === "Detailing")!;
  expect(store.getCategories("ann").some((x) => x.id === c.id)).toBe(false);
  expect(() => store.saveEvent("ann", car, null, { ...repair, items: [{ ...repair.items[0], categoryId: c.id }] })).toThrow(access.UserError);
  expect(() => store.deleteCategory("ann", c.id)).toThrow(access.UserError);
  expect(() => store.deleteCategory("ann", "fuel")).toThrow(access.UserError);
  const [v] = store.garageFor("bob");
  store.saveEvent("bob", v.id, null, { ...repair, items: [{ ...repair.items[0], categoryId: c.id }] });
  expect(() => store.deleteCategory("bob", c.id)).toThrow(/used on 1 entry/);
});

test("what was ticked on an entry decides when a reminder starts over", async () => {
  const { lastMatch } = await import("@/lib/reminders");
  const mine = store.createVehicle("ann", base);
  store.saveReminder("ann", mine, null, oil);
  const get = () => store.garageFor("ann").find((v) => v.id === mine)!;
  const { id } = get().reminders[0];
  const last = () => lastMatch(get().reminders[0], get().events)?.date ?? null;
  const visit = (date: string, description: string, done?: boolean) => ({ ...repair, date, items: [{ categoryId: "repair", description, cost: 1 }], reminders: done === undefined ? undefined : { [id]: done, elsewhere: true } });

  store.saveEvent("ann", mine, null, visit("2026-01-05", "Oil change"));
  expect(last()).toBe("2026-01-05");
  store.saveEvent("ann", mine, null, visit("2026-01-06", "Big service", true));
  expect(last()).toBe("2026-01-06");
  const big = get().events.find((e) => e.date === "2026-01-06")!;
  // Unticking, and saving again, sticks.
  store.saveEvent("ann", mine, big.id, visit("2026-01-06", "Oil change looked at", false));
  expect(last()).toBe("2026-01-05");
  expect(get().events.find((e) => e.id === big.id)!.reminders).toEqual({ [id]: false });

  const before = store.setLastDone("ann", mine, id, { lastDate: "2026-02-01", lastOdometer: null });
  expect(before).toEqual({ lastDate: null, lastOdometer: null });
  expect(get().reminders[0].lastDate).toBe("2026-02-01");
  expect(() => store.setLastDone("bob", mine, id, before)).toThrow(access.UserError);
  store.deleteReminder("ann", mine, id);
  expect(get().events.every((e) => !Object.keys(e.reminders).length)).toBe(true);
  store.deleteVehicle("ann", mine);
});

test("a time zone is kept per person, beside their units", () => {
  store.saveTimeZone("cat", "Asia/Tokyo");
  expect(store.datesFor("cat")(new Date("2026-03-01T20:00:00Z"))).toBe("2026-03-02");
  expect(store.datesFor("bob")(new Date("2026-03-01T20:00:00Z"))).toBe("2026-03-01");
  const prefs = store.getPrefs("cat");
  store.savePrefs("cat", { ...prefs, currency: "JPY" });
  expect(store.timeZoneOf("cat")).toBe("Asia/Tokyo");
});

test("an import can be undone without touching other entries", () => {
  const row = { type: "fuel" as const, date: "2026-02-01", odometer: 1000, volume: 500, fullTank: true, missedPrevious: false, items: [{ categoryId: "fuel", description: null, cost: 100 }], vendor: null, notes: null };
  expect(() => store.importRows("ann", car, "bad.csv", [row, { ...row, items: [{ ...row.items[0], categoryId: "nope" }] }])).toThrow(access.UserError);
  expect(store.eventsFor("ann", car)).toHaveLength(1);
  store.importRows("ann", car, "a.csv", [row, row]);
  expect(store.eventsFor("ann", car)).toHaveLength(3);
  store.undoImport("ann", car, store.importsFor("ann", car)[0].id);
  expect(store.eventsFor("ann", car)).toHaveLength(1);
});

describe("bringing things back", () => {
  const ids = () => store.eventsFor("ann", car).map((e) => e.id).sort();
  const row = { type: "fuel" as const, date: "2026-02-01", odometer: 1000, volume: 500, fullTank: true, missedPrevious: false, items: [{ categoryId: "fuel", description: null, cost: 100 }], vendor: null, notes: null };

  test("a deleted entry is gone everywhere until it's restored, and only people on the car can do that", () => {
    const before = ids();
    store.deleteEvent("ann", car, before[0]);
    expect(ids()).toEqual([]);
    expect(store.garageFor("ann").find((v) => v.id === car)!.events).toEqual([]);
    expect(store.eventKeys("ann", car)).toEqual([]);
    expect(() => store.saveEvent("ann", car, before[0], repair)).toThrow(/already deleted/);
    expect(store.deletedFor("ann").filter((d) => d.id === before[0])).toMatchObject([{ kind: "entry", by: "ann", items: [{ description: "Belt" }] }]);
    expect(store.deletedFor("bob").some((d) => d.id === before[0])).toBe(false);
    expect(() => store.restoreEvent("bob", car, before[0])).toThrow(access.UserError);
    expect(() => store.restoreEvent("bob", store.garageFor("bob")[0].id, before[0])).toThrow(access.UserError);
    store.restoreEvent("ann", car, before[0]);
    expect(ids()).toEqual(before);
    expect(store.deletedFor("ann").some((d) => d.id === before[0])).toBe(false);
  });

  test("an import comes back whole, without what was deleted from it earlier", async () => {
    const before = ids();
    store.importRows("ann", car, "b.csv", [row, { ...row, date: "2026-02-02" }, { ...row, date: "2026-02-03" }]);
    const [imp] = store.importsFor("ann", car);
    const [first] = store.eventsFor("ann", car).filter((e) => e.importId === imp.id);
    store.deleteEvent("ann", car, first.id);
    await new Promise((r) => setTimeout(r, 5));
    store.undoImport("ann", car, imp.id);
    expect(ids()).toEqual(before);
    expect(store.importsFor("ann", car)).toEqual([]);
    expect(store.deletedFor("ann").find((d) => d.id === imp.id)).toMatchObject({ kind: "import", entries: 2 });
    expect(() => store.restoreImport("bob", car, imp.id)).toThrow(access.UserError);
    store.restoreImport("ann", car, imp.id);
    expect(ids()).toHaveLength(before.length + 2);
    store.undoImport("ann", car, imp.id);
    // Brought back by itself, it stays when the import is removed for good.
    store.restoreEvent("ann", car, first.id);
    const { purge } = await import("../../scripts/backup.mjs");
    purge(undefined, Date.now() + 31 * 86_400_000);
    expect(ids()).toEqual([...before, first.id].sort());
    expect(() => store.restoreImport("ann", car, imp.id)).toThrow(/any more/);
    store.deleteEvent("ann", car, first.id);
  });

  test("a deleted car is out of reach for everyone until its owner brings it back", () => {
    const c = store.createVehicle("ann", base);
    store.acceptInvite("cat", store.createInvite("ann", c));
    const waiting = store.createInvite("ann", c);
    store.saveEvent("cat", c, null, repair);
    expect(() => store.deleteVehicle("cat", c)).toThrow(access.UserError);
    store.deleteVehicle("ann", c);
    for (const who of ["ann", "cat"]) {
      expect(access.vehicleFor(who, c)).toBeNull();
      expect(() => store.eventsFor(who, c)).toThrow(access.UserError);
    }
    expect(store.readInvite(waiting)).toBeNull();
    expect(store.deletedFor("cat")).toEqual([]);
    expect(() => store.restoreVehicle("cat", c)).toThrow(access.UserError);
    expect(() => store.restoreVehicle("bob", c)).toThrow(access.UserError);
    store.restoreVehicle("ann", c);
    expect(store.eventsFor("cat", c)).toHaveLength(1);
    store.removePerson("ann", c, "cat");
    store.deleteVehicle("ann", c);
  });

  test("after 30 days it can't be brought back", async () => {
    const [id] = ids();
    store.deleteEvent("ann", car, id);
    const { db } = await import("@/db");
    const { events } = await import("@/db/schema");
    db.update(events).set({ deletedAt: new Date(Date.now() - 31 * 86_400_000) }).where(eq(events.id, id)).run();
    expect(store.deletedFor("ann").some((d) => d.id === id)).toBe(false);
    expect(() => store.restoreEvent("ann", car, id)).toThrow(/any more/);
    db.update(events).set({ deletedAt: null }).where(eq(events.id, id)).run();
  });

  test("a category only deleted entries use can't be removed yet", () => {
    store.saveCategory("ann", null, "Parking");
    const c = store.getCategories("ann").find((x) => x.name === "Parking")!;
    store.saveEvent("ann", car, null, { ...repair, items: [{ categoryId: c.id, description: "Garage", cost: 5 }] });
    const e = store.eventsFor("ann", car).find((x) => x.items[0].categoryId === c.id)!;
    store.deleteEvent("ann", car, e.id);
    expect(() => store.deleteCategory("ann", c.id)).toThrow(/deleted lately/);
  });
});

describe("sharing", () => {
  const share = () => store.acceptInvite("bob", store.createInvite("ann", car));
  const bobsCat = () => store.getCategories("bob").find((c) => c.name === "Detailing" && c.userId === "bob")!;

  test("only the owner can invite, and a link works once", () => {
    expect(() => store.createInvite("bob", car)).toThrow(access.UserError);
    const token = store.createInvite("ann", car);
    expect(store.readInvite(token)).toMatchObject({ vehicleId: car, from: "ann" });
    expect(store.readInvite("x".repeat(32))).toBeNull();
    // The owner opening their own link doesn't use it up.
    store.acceptInvite("ann", token);
    expect(store.acceptInvite("bob", token)).toBe(car);
    expect(() => store.acceptInvite("cat", token)).toThrow(/already used/);
    expect(store.peopleFor("bob", car).map((p) => [p.id, p.role])).toEqual([["ann", "owner"], ["bob", "driver"]]);
  });

  test("cancelled and expired links don't work", async () => {
    const token = store.createInvite("ann", car);
    store.cancelInvite("ann", car, store.invitesFor("ann", car)[0].id);
    expect(() => store.acceptInvite("cat", token)).toThrow(access.UserError);
    const old = store.createInvite("ann", car);
    const { db } = await import("@/db");
    const { invites } = await import("@/db/schema");
    db.update(invites).set({ expiresAt: new Date(Date.now() - 1000) }).run();
    expect(() => store.acceptInvite("cat", old)).toThrow(access.UserError);
    expect(store.garageFor("cat")).toEqual([]);
  });

  test("a driver works with entries, but not with the car itself", () => {
    store.saveEvent("bob", car, null, { ...repair, items: [{ categoryId: bobsCat().id, description: null, cost: 50 }] });
    expect(store.eventsFor("ann", car).map((e) => e.by).sort()).toEqual(["ann", "bob"]);
    for (const attempt of [
      () => store.updateVehicle("bob", car, { name: "Mine" }),
      () => store.updateVehicle("bob", car, { archived: true }),
      () => store.deleteVehicle("bob", car),
      () => store.createInvite("bob", car),
      () => store.invitesFor("bob", car),
      () => store.cancelInvite("bob", car, "x"),
      () => store.removePerson("bob", car, "ann"),
      () => store.removePerson("ann", car, "ann"),
    ]) expect(attempt).toThrow(access.UserError);
  });

  test("a shared category stays on the car it came with", () => {
    const c = bobsCat();
    expect(store.getCategories("ann", car).some((x) => x.id === c.id)).toBe(true);
    const other = store.createVehicle("ann", base);
    expect(() => store.saveEvent("ann", other, null, { ...repair, items: [{ categoryId: c.id, description: null, cost: 1 }] })).toThrow(access.UserError);
    expect(() => store.deleteCategory("ann", c.id)).toThrow(access.UserError);
    // Someone else editing an entry doesn't change who logged it.
    const e = store.eventsFor("ann", car).find((x) => x.by === "bob")!;
    store.saveEvent("ann", car, e.id, { ...repair, items: [{ categoryId: c.id, description: "Wax", cost: 60 }] });
    expect(store.eventsFor("ann", car).find((x) => x.id === e.id)!.by).toBe("bob");
    store.deleteVehicle("ann", other);
  });

  test("leaving keeps the entries, under the owner's own category", () => {
    const total = store.eventsFor("ann", car).length;
    store.removePerson("bob", car, "bob");
    expect(() => store.eventsFor("bob", car)).toThrow(access.UserError);
    expect(store.eventsFor("ann", car)).toHaveLength(total);
    const mine = store.getCategories("ann").filter((c) => c.name === "Detailing");
    expect(mine).toHaveLength(1);
    expect(mine[0].userId).toBe("ann");
    // The one bob uses on another car is untouched.
    expect(store.garageFor("bob")[0].events.some((e) => e.items.some((i) => i.categoryId === bobsCat().id))).toBe(true);
  });

  test("a driver can delete their account and the car stays whole", async () => {
    share();
    store.saveEvent("bob", car, null, { ...repair, items: [{ categoryId: bobsCat().id, description: null, cost: 70 }] });
    const total = store.eventsFor("ann", car).length;
    store.deleteUserCars("bob");
    const { db } = await import("@/db");
    const { user } = await import("@/db/schema");
    db.delete(user).where(eq(user.id, "bob")).run();
    expect(store.eventsFor("ann", car)).toHaveLength(total);
    expect(store.eventsFor("ann", car).filter((e) => e.by === null).length).toBeGreaterThan(0);
    expect(store.peopleFor("ann", car)).toHaveLength(1);
  });
});

test("deleting an account's cars removes everything under them, lately deleted ones too", async () => {
  store.createVehicle("cat", base);
  store.deleteVehicle("ann", store.createVehicle("ann", base));
  store.deleteUserCars("ann");
  const { db } = await import("@/db");
  const { user, vehicleMembers } = await import("@/db/schema");
  expect(db.select().from(vehicleMembers).where(eq(vehicleMembers.userId, "ann")).all()).toEqual([]);
  db.delete(user).where(eq(user.id, "ann")).run();
  expect(store.garageFor("ann")).toEqual([]);
  expect(store.garageFor("cat")).toHaveLength(1);
});
