import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventForm } from "@/components/event-form";
import { FormHead } from "@/components/form-head";
import { ConfirmButton } from "@/components/ui";
import { deleteEvent, restore } from "@/lib/actions";
import { formCategories, formUnits } from "@/lib/event-form-props";
import { vehiclePage } from "@/lib/pages";
import { datesFor, eventsFor, garageFor, getCategories, KEPT_DAYS } from "@/lib/store";
import { suggest } from "@/lib/suggest";
import { distanceInput, formatDate, moneyInput, volumeInput } from "@/lib/units";

export const metadata: Metadata = { title: "Edit entry" };
const NAMES = { fuel: "fill-up", service: "service", expense: "cost" };

export default async function Page({ params }: { params: Promise<{ id: string; eventId: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const { eventId } = await params;
  const e = eventsFor(user.id, vehicle.id).find((x) => x.id === eventId) ?? notFound();
  // 712 reads as 712.00. A finer amount from an import keeps all its digits.
  const { decimals } = formUnits(prefs);
  const money = (milli: number) => { const full = moneyInput(milli); const short = Number(full).toFixed(decimals); return Number(short) === Number(full) ? short : full; };
  const garage = garageFor(user.id);
  const own = garage.find((g) => g.id === vehicle.id)!;
  const { vendors, descriptions } = suggest(own.events, garage.filter((g) => g !== own).flatMap((g) => g.events), e.type);
  const who = own.people.length > 1 && [
    e.by && `Logged by ${e.createdBy === user.id ? "you" : e.by}.`,
    e.changedBy && `Last changed by ${e.updatedBy === user.id ? "you" : e.changedBy} on ${formatDate(datesFor(user.id)(e.updatedAt!))}.`,
  ].filter(Boolean).join(" ");
  return (
    <>
      <FormHead v={vehicle} title={`Edit ${NAMES[e.type]}`} />
      <EventForm
        vehicleId={vehicle.id} eventId={e.id} units={formUnits(prefs)} categories={formCategories(getCategories(user.id, vehicle.id), e.type)} reminders={own.reminders.map(({ id, name }) => ({ id, name }))} lastOdometer="" tank={null} prefs={prefs}
        suggestions={{ vendors, descriptions, chips: [], lastPrice: null }}
        initial={{
          type: e.type, date: e.date, vendor: e.vendor ?? "", notes: e.notes ?? "",
          odometer: e.odometer === null ? "" : distanceInput(e.odometer, prefs.distanceUnit),
          volume: e.fuel ? volumeInput(e.fuel.volume, prefs.volumeUnit) : "",
          fullTank: e.fuel?.fullTank ?? true, missedPrevious: e.fuel?.missedPrevious ?? false,
          items: e.items.map((i) => ({ categoryId: i.categoryId, description: i.description ?? "", cost: money(Math.abs(i.cost)), back: i.cost < 0 })),
          reminders: e.reminders,
        }}
      />
      <div className="panel mt-4 space-y-4 p-5 sm:p-7 lg:max-w-3xl">
        {who && <p className="text-muted">{who}</p>}
        <ConfirmButton label="Delete entry" confirm="Delete it" question={`Delete this entry? You can bring it back for ${KEPT_DAYS} days.`}
          undo={{ said: "Entry deleted", action: restore.bind(null, "entry", vehicle.id, e.id) }} action={deleteEvent.bind(null, vehicle.id, e.id)} after={`/vehicles/${vehicle.id}`} />
      </div>
    </>
  );
}
