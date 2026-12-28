import type { Metadata } from "next";
import Link from "next/link";
import { Car } from "@/components/car";
import { EventForm } from "@/components/event-form";
import { FormHead } from "@/components/form-head";
import { formCategories, formUnits } from "@/lib/event-form-props";
import { openTank, readings } from "@/lib/metrics";
import { vehiclePage } from "@/lib/pages";
import { garageFor, getCategories } from "@/lib/store";
import { formatDistance } from "@/lib/units";

const TITLES = { fuel: "Add fill-up", service: "Add service", expense: "Add other cost" };
const TYPES = [["fuel", "Fill-up"], ["service", "Service"], ["expense", "Other cost"]] as const;
export const metadata: Metadata = { title: "Add entry" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const asked = (await searchParams).type;
  const type = asked === "service" || asked === "expense" ? asked : "fuel";
  const categories = formCategories(getCategories(user.id), type);
  const garage = garageFor(user.id);
  const v = garage.find((g) => g.id === vehicle.id)!;
  const cars = garage.filter((g) => !g.archived || g.id === v.id);
  return (
    <>
      <FormHead v={vehicle} title={TITLES[type]} />
      {cars.length > 1 && (
        <nav aria-label="Vehicle" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {cars.map((c) => (
            <Link key={c.id} href={`/vehicles/${c.id}/events/new?type=${type}`} replace aria-current={c.id === v.id ? "true" : undefined}
              className="flex min-h-12 max-w-56 flex-none items-center gap-2.5 glass rounded-2xl py-1.5 pr-4 pl-2 shadow-none font-semibold aria-[current]:[--clear:100%] aria-[current]:outline-2 aria-[current]:-outline-offset-2 aria-[current]:outline-ink">
              <span data-paint={c.paint} className="painted grid h-9 w-14 flex-none place-items-center rounded-[10px] px-1"><Car body={c.body} paint={c.paint} className="w-full" /></span>
              <span className="truncate">{c.name}</span>
            </Link>
          ))}
        </nav>
      )}
      <nav aria-label="Entry type" className="segment glass mt-3 lg:max-w-[calc(60%-0.5rem)]">
        {TYPES.map(([t, label]) => <Link key={t} href={`/vehicles/${v.id}/events/new?type=${t}`} replace aria-current={t === type ? "true" : undefined}>{label}</Link>)}
      </nav>
      <EventForm
        key={`${v.id}-${type}`} vehicleId={v.id} eventId={null} units={formUnits(prefs)} categories={categories}
        lastOdometer={formatDistance(readings(v.metric).at(-1)!.odometer, prefs)} tank={openTank(v.metric)} prefs={prefs}
        initial={{
          type, date: "", odometer: "", vendor: "", notes: "", volume: "", fullTank: true, missedPrevious: false,
          items: [{ categoryId: type === "fuel" ? "fuel" : categories[0].id, description: "", cost: "" }],
        }}
      />
    </>
  );
}
