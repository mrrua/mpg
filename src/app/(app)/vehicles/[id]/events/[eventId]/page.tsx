import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventForm } from "@/components/event-form";
import { FormHead } from "@/components/form-head";
import { ConfirmButton } from "@/components/ui";
import { deleteEvent } from "@/lib/actions";
import { formCategories, formUnits } from "@/lib/event-form-props";
import { vehiclePage } from "@/lib/pages";
import { eventsFor, getCategories } from "@/lib/store";
import { distanceInput, moneyInput, volumeInput } from "@/lib/units";

export const metadata: Metadata = { title: "Edit entry" };
const NAMES = { fuel: "fill-up", service: "service", expense: "cost" };

export default async function Page({ params }: { params: Promise<{ id: string; eventId: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const { eventId } = await params;
  const e = eventsFor(user.id, vehicle.id).find((x) => x.id === eventId) ?? notFound();
  // 712 reads as 712.00. A finer amount from an import keeps all its digits.
  const { decimals } = formUnits(prefs);
  const money = (milli: number) => { const full = moneyInput(milli); const short = Number(full).toFixed(decimals); return Number(short) === Number(full) ? short : full; };
  return (
    <>
      <FormHead v={vehicle} title={`Edit ${NAMES[e.type]}`} />
      <EventForm
        vehicleId={vehicle.id} eventId={e.id} units={formUnits(prefs)} categories={formCategories(getCategories(user.id, vehicle.id), e.type)} lastOdometer="" tank={null} prefs={prefs}
        initial={{
          type: e.type, date: e.date, vendor: e.vendor ?? "", notes: e.notes ?? "",
          odometer: e.odometer === null ? "" : distanceInput(e.odometer, prefs.distanceUnit),
          volume: e.fuel ? volumeInput(e.fuel.volume, prefs.volumeUnit) : "",
          fullTank: e.fuel?.fullTank ?? true, missedPrevious: e.fuel?.missedPrevious ?? false,
          items: e.items.map((i) => ({ categoryId: i.categoryId, description: i.description ?? "", cost: money(i.cost) })),
        }}
      />
      <div className="panel mt-4 p-5 sm:p-7 lg:max-w-3xl">
        <ConfirmButton label="Delete entry" confirm="Delete it" question="Delete this entry? This can’t be undone." action={deleteEvent.bind(null, vehicle.id, e.id)} after={`/vehicles/${vehicle.id}`} />
      </div>
    </>
  );
}
