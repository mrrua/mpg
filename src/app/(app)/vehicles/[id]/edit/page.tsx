import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArchiveButton } from "@/components/archive-button";
import { ConfirmButton } from "@/components/ui";
import { VehicleForm } from "@/components/vehicle-form";
import { deleteVehicle, restore } from "@/lib/actions";
import { asBody, asPaint } from "@/lib/looks";
import { vehiclePage } from "@/lib/pages";
import { distanceInput } from "@/lib/units";

export const metadata: Metadata = { title: "Edit vehicle" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { vehicle: v, prefs } = await vehiclePage(params);
  if (v.role !== "owner") notFound();
  return (
    <>
      <VehicleForm
        id={v.id} unit={prefs.distanceUnit}
        initial={{
          name: v.name, year: v.year ? String(v.year) : "", make: v.make ?? "", model: v.model ?? "", plate: v.plate ?? "", body: asBody(v.body), paint: asPaint(v.paint),
          startDate: v.startDate, startOdometer: distanceInput(v.startOdometer, prefs.distanceUnit),
        }}
      />
      <section className="panel mt-4 space-y-4 p-5 sm:mt-5 sm:p-7 lg:ml-[calc(50%+0.625rem)]">
        <h2>{v.archived ? "Archived" : "No longer driving it?"}</h2>
        <p>Archived vehicles keep their history and stay in reports.</p>
        <ArchiveButton id={v.id} archived={v.archived} />
        <ConfirmButton
          label="Delete vehicle" confirm="Delete it all" after="/garage" action={deleteVehicle.bind(null, v.id)}
          question={`Delete ${v.name} and its whole history, for everyone on it? You can bring it back for 30 days.`}
          undo={{ said: "Vehicle deleted", action: restore.bind(null, "vehicle", v.id, v.id) }}
        />
      </section>
    </>
  );
}
