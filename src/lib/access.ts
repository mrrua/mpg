import "server-only";
import { and, eq, getTableColumns } from "drizzle-orm";
import { db } from "@/db";
import { vehicleMembers, vehicles } from "@/db/schema";

export type Vehicle = typeof vehicles.$inferSelect;

/* Every read or change to a vehicle, and anything under it, starts here.
 * Sharing a car later means adding roles to vehicle_members and checking them in this file. */

export function vehiclesFor(userId: string): Vehicle[] {
  return db
    .select(getTableColumns(vehicles))
    .from(vehicles)
    .innerJoin(vehicleMembers, eq(vehicleMembers.vehicleId, vehicles.id))
    .where(eq(vehicleMembers.userId, userId))
    .orderBy(vehicles.archived, vehicles.createdAt)
    .all();
}

export function vehicleFor(userId: string, vehicleId: string): Vehicle | null {
  return (
    db
      .select(getTableColumns(vehicles))
      .from(vehicles)
      .innerJoin(vehicleMembers, eq(vehicleMembers.vehicleId, vehicles.id))
      .where(and(eq(vehicleMembers.userId, userId), eq(vehicles.id, vehicleId)))
      .get() ?? null
  );
}

/** A problem worth showing to the person, as opposed to a bug. */
export class UserError extends Error {}

export function mustHaveVehicle(userId: string, vehicleId: string): Vehicle {
  const v = vehicleFor(userId, vehicleId);
  if (!v) throw new UserError("That vehicle isn't in your garage.");
  return v;
}
