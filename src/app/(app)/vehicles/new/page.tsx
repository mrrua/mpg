import type { Metadata } from "next";
import { BackLink } from "@/components/chrome";
import { VehicleForm } from "@/components/vehicle-form";
import { requireUser } from "@/lib/auth";
import { getPrefs } from "@/lib/store";

export const metadata: Metadata = { title: "Add a vehicle" };

export default async function Page() {
  const user = await requireUser();
  return (
    <>
      <BackLink href="/garage">Garage</BackLink>
      <h1>Add a vehicle</h1>
      <VehicleForm id={null} unit={getPrefs(user.id).distanceUnit} initial={{ name: "", year: "", make: "", model: "", plate: "", startDate: "", startOdometer: "" }} />
    </>
  );
}
