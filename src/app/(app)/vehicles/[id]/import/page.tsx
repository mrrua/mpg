import type { Metadata } from "next";
import { FormHead } from "@/components/form-head";
import { ImportWizard } from "@/components/import-wizard";
import { ConfirmButton } from "@/components/ui";
import { restore, undoImport } from "@/lib/actions";
import { vehiclePage } from "@/lib/pages";
import { datesFor, eventKeys, eventsFor, getCategories, importsFor } from "@/lib/store";
import { formatDate } from "@/lib/units";

export const metadata: Metadata = { title: "Import a CSV" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const dateOf = datesFor(user.id);
  const past = importsFor(user.id, vehicle.id);
  return (
    <>
      <FormHead v={vehicle} title="Import a CSV" />
      <ImportWizard
        vehicleId={vehicle.id} name={vehicle.name} prefs={prefs} existing={eventKeys(user.id, vehicle.id)}
        start={{ date: vehicle.startDate, odometer: vehicle.startOdometer }}
        logged={eventsFor(user.id, vehicle.id).map(({ id, date, odometer, fuel }) => ({ id, date, odometer, fuel }))}
        categories={getCategories(user.id, vehicle.id).map((c) => ({ id: c.id, name: c.name, credit: c.credit }))}
      />
      {past.length > 0 && (
        <section className="panel mt-4 p-5 sm:mt-5 sm:p-7">
          <h2 className="mb-2">Past imports</h2>
          <ul className="divide-y divide-line">
            {past.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 break-words"><strong>{i.fileName}</strong><span className="block text-sm text-muted">{i.rowCount} {i.rowCount === 1 ? "entry" : "entries"} on {formatDate(dateOf(i.createdAt))}</span></span>
                <ConfirmButton label="Undo import" confirm="Remove them" question="Remove every entry this import added, including any you’ve edited since? You can bring them back for 30 days." action={undoImport.bind(null, vehicle.id, i.id)} undo={{ said: "Import removed", action: restore.bind(null, "import", vehicle.id, i.id) }} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
