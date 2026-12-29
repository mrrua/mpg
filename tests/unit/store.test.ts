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

test("an import can be undone without touching other entries", () => {
  const row = { type: "fuel" as const, date: "2026-02-01", odometer: 1000, volume: 500, fullTank: true, missedPrevious: false, categoryId: "fuel", description: null, cost: 100, vendor: null, notes: null };
  expect(() => store.importRows("ann", car, "bad.csv", [row, { ...row, categoryId: "nope" }])).toThrow(access.UserError);
  expect(store.eventsFor("ann", car)).toHaveLength(1);
  store.importRows("ann", car, "a.csv", [row, row]);
  expect(store.eventsFor("ann", car)).toHaveLength(3);
  store.undoImport("ann", car, store.importsFor("ann", car)[0].id);
  expect(store.eventsFor("ann", car)).toHaveLength(1);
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

test("deleting an account's cars removes everything under them", () => {
  store.createVehicle("cat", base);
  store.deleteUserCars("ann");
  expect(store.garageFor("ann")).toEqual([]);
  expect(store.garageFor("cat")).toHaveLength(1);
});
