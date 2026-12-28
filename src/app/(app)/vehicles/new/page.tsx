import type { Metadata } from "next";
import { VehicleForm } from "@/components/vehicle-form";
import { vehiclesFor } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { freshPaint } from "@/lib/looks";
import { getPrefs } from "@/lib/store";

export const metadata: Metadata = { title: "Add a vehicle" };

export default async function Page() {
  const user = await requireUser();
  const paint = freshPaint(vehiclesFor(user.id).map((v) => v.paint));
  return <VehicleForm id={null} unit={getPrefs(user.id).distanceUnit} initial={{ name: "", year: "", make: "", model: "", plate: "", body: "sedan", paint, startDate: "", startOdometer: "" }} />;
}
