import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TripPlanner } from "@/components/trip-planner";
import { requireUser } from "@/lib/auth";
import { defaultFilter, garageFor, getCategories, getPrefs } from "@/lib/store";
import { tripCar } from "@/lib/trip";

export const metadata: Metadata = { title: "Trip cost" };

export default async function Page() {
  const user = await requireUser();
  const filter = defaultFilter(getCategories(user.id));
  const cars = garageFor(user.id).filter((v) => !v.archived);
  if (!cars.length) redirect("/garage");
  return <TripPlanner prefs={getPrefs(user.id)} cars={cars.map((v) => ({ id: v.id, name: v.name, body: v.body, paint: v.paint, ...tripCar(v.metric, filter) }))} />;
}
