import type { Metadata } from "next";
import Link from "next/link";
import { ImportWizard } from "@/components/import-wizard";
import { ConfirmButton } from "@/components/ui";
import { undoImport } from "@/lib/actions";
import { vehiclePage } from "@/lib/pages";
import { eventKeys, getCategories, importsFor } from "@/lib/store";
import { formatDate } from "@/lib/units";

export const metadata: Metadata = { title: "Import a CSV" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const past = importsFor(user.id, vehicle.id);
  return (
    <>
      <p className="font-semibold text-muted"><Link href={`/vehicles/${vehicle.id}`} className="hover:underline">{vehicle.name}</Link></p>
      <h1>Import a CSV</h1>
      <ImportWizard
        vehicleId={vehicle.id} prefs={prefs} existing={eventKeys(user.id, vehicle.id)}
        categories={getCategories(user.id).map((c) => ({ id: c.id, name: c.name }))}
      />
      {past.length > 0 && (
        <section className="mt-12 border-t border-line pt-6">
          <h2 className="mb-3">Past imports</h2>
          <ul className="panel divide-y divide-line">
            {past.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0 break-words"><strong>{i.fileName}</strong><span className="block text-sm text-muted">{i.rowCount} entries on {formatDate(i.createdAt.toISOString().slice(0, 10))}</span></span>
                <ConfirmButton label="Undo import" confirm="Remove them" question="Remove every entry this import added, including any you’ve edited since?" action={undoImport.bind(null, vehicle.id, i.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
