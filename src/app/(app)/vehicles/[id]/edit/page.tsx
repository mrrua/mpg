import type { Metadata } from "next";
import { ArchiveButton } from "@/components/archive-button";
import { BackLink } from "@/components/chrome";
import { ConfirmButton } from "@/components/ui";
import { VehicleForm } from "@/components/vehicle-form";
import { deleteVehicle } from "@/lib/actions";
import { vehiclePage } from "@/lib/pages";
import { distanceInput } from "@/lib/units";

export const metadata: Metadata = { title: "Edit vehicle" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { vehicle: v, prefs } = await vehiclePage(params);
  return (
    <>
      <BackLink href={`/vehicles/${v.id}`}>{v.name}</BackLink>
      <h1>Edit vehicle</h1>
      <VehicleForm
        id={v.id} unit={prefs.distanceUnit}
        initial={{
          name: v.name, year: v.year ? String(v.year) : "", make: v.make ?? "", model: v.model ?? "", plate: v.plate ?? "",
          startDate: v.startDate, startOdometer: distanceInput(v.startOdometer, prefs.distanceUnit),
        }}
      />
      <section className="mt-12 max-w-lg space-y-4 border-t border-line pt-6">
        <h2>{v.archived ? "Archived" : "No longer driving it?"}</h2>
        <p>Archived vehicles keep their history and stay in reports.</p>
        <ArchiveButton id={v.id} archived={v.archived} />
        <ConfirmButton
          label="Delete vehicle" confirm="Delete it all" after="/garage" action={deleteVehicle.bind(null, v.id)}
          question={`Delete ${v.name} and its whole history? This can’t be undone.`}
        />
      </section>
    </>
  );
}
