import type { Metadata } from "next";
import { EventForm } from "@/components/event-form";
import { formCategories, formUnits } from "@/lib/event-form-props";
import { readings } from "@/lib/metrics";
import { vehiclePage } from "@/lib/pages";
import { eventsFor, getCategories } from "@/lib/store";
import { formatDistance } from "@/lib/units";

const TITLES = { fuel: "Add fill-up", service: "Add service", expense: "Add other cost" };
export const metadata: Metadata = { title: "Add entry" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const asked = (await searchParams).type;
  const type = asked === "service" || asked === "expense" ? asked : "fuel";
  const categories = formCategories(getCategories(user.id), type);
  const last = readings({ ...vehicle, events: eventsFor(user.id, vehicle.id).map((e) => ({ ...e, items: [] })) }).at(-1)!;
  return (
    <>
      <p className="font-semibold text-muted">{vehicle.name}</p>
      <h1>{TITLES[type]}</h1>
      <EventForm
        key={type} vehicleId={vehicle.id} eventId={null} units={formUnits(prefs)} categories={categories} lastOdometer={formatDistance(last.odometer, prefs)}
        initial={{
          type, date: "", odometer: "", vendor: "", notes: "", volume: "", fullTank: true, missedPrevious: false,
          items: [{ categoryId: type === "fuel" ? "fuel" : categories[0].id, description: "", cost: "" }],
        }}
      />
    </>
  );
}
