import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/chrome";
import { EventForm } from "@/components/event-form";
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
  return (
    <>
      <BackLink href={`/vehicles/${vehicle.id}`}>{vehicle.name}</BackLink>
      <h1>Edit {NAMES[e.type]}</h1>
      <EventForm
        vehicleId={vehicle.id} eventId={e.id} units={formUnits(prefs)} categories={formCategories(getCategories(user.id), e.type)} lastOdometer=""
        initial={{
          type: e.type, date: e.date, vendor: e.vendor ?? "", notes: e.notes ?? "",
          odometer: e.odometer === null ? "" : distanceInput(e.odometer, prefs.distanceUnit),
          volume: e.fuel ? volumeInput(e.fuel.volume, prefs.volumeUnit) : "",
          fullTank: e.fuel?.fullTank ?? true, missedPrevious: e.fuel?.missedPrevious ?? false,
          items: e.items.map((i) => ({ categoryId: i.categoryId, description: i.description ?? "", cost: moneyInput(i.cost) })),
        }}
      />
      <div className="mt-10 max-w-lg border-t border-line pt-6">
        <ConfirmButton label="Delete entry" confirm="Delete it" question="Delete this entry? This can’t be undone." action={deleteEvent.bind(null, vehicle.id, e.id)} after={`/vehicles/${vehicle.id}`} />
      </div>
    </>
  );
}
