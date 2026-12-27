import "server-only";
import { notFound } from "next/navigation";
import { vehicleFor } from "./access";
import { requireUser } from "./auth";
import { getPrefs } from "./store";

/** What every page under /vehicles/[id] needs, or a 404 when the car isn't this person's. */
export async function vehiclePage(params: Promise<{ id: string }>) {
  const user = await requireUser();
  const { id } = await params;
  const vehicle = vehicleFor(user.id, id) ?? notFound();
  return { user, vehicle, prefs: getPrefs(user.id) };
}
