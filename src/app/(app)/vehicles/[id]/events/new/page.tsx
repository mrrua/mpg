import type { Metadata } from "next";
import Link from "next/link";
import { CarSwitch } from "@/components/car-switch";
import { EventForm } from "@/components/event-form";
import { FormHead } from "@/components/form-head";
import { SERVICE_CATEGORIES } from "@/lib/csv";
import { formCategories, formUnits } from "@/lib/event-form-props";
import { fuelPrice } from "@/lib/entry-check";
import { openTank, readings } from "@/lib/metrics";
import { lastMatch, mentions } from "@/lib/reminders";
import { vehiclePage } from "@/lib/pages";
import { garageFor, getCategories } from "@/lib/store";
import { suggest } from "@/lib/suggest";
import { formatDistance } from "@/lib/units";

const TITLES = { fuel: "Add fill-up", service: "Add service", expense: "Add other cost" };
const TYPES = [["fuel", "Fill-up"], ["service", "Service"], ["expense", "Other cost"]] as const;
export const metadata: Metadata = { title: "Add entry" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; reminder?: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const { type: asked, reminder } = await searchParams;
  const garage = garageFor(user.id);
  const v = garage.find((g) => g.id === vehicle.id)!;
  const cars = garage.filter((g) => !g.archived || g.id === v.id);
  const all = getCategories(user.id, vehicle.id);
  // Logging a reminder starts with its name filled in and its box ticked.
  const due = v.reminders.find((r) => r.id === reminder);
  const before = due && lastMatch(due, v.events);
  // Filed like last time, or by its name: “Registration” goes under Registration and tax.
  const usual = due && (before?.categoryId ?? all.find((c) => c.id !== "fuel" && mentions(c.name, due.name))?.id ?? "maintenance");
  const type = asked === "fuel" || asked === "service" || asked === "expense" ? asked : !usual ? "fuel" : SERVICE_CATEGORIES.has(usual) ? "service" : "expense";
  const categories = formCategories(all, type);
  const category = categories.find((c) => c.id === usual) ?? categories[0];
  const { lastPrice, ...names } = suggest(v.events, garage.filter((g) => g.id !== v.id).flatMap((g) => g.events), type);
  const keep = due ? `&reminder=${due.id}` : "";
  return (
    <>
      <FormHead v={vehicle} title={TITLES[type]} />
      {cars.length > 1 && <CarSwitch cars={cars.map(({ id, name, body, paint }) => ({ id, name, body, paint }))} current={v.id} type={type} />}
      <nav data-keep aria-label="Entry type" className="segment glass mt-3 lg:max-w-[calc(60%-0.5rem)]">
        {TYPES.map(([t, label]) => <Link key={t} href={`/vehicles/${v.id}/events/new?type=${t}${keep}`} replace aria-current={t === type ? "true" : undefined}>{label}</Link>)}
      </nav>
      <EventForm
        key={`${v.id}-${type}`} vehicleId={v.id} eventId={null} units={formUnits(prefs)} categories={categories} reminders={v.reminders.map(({ id, name }) => ({ id, name }))}
        lastOdometer={formatDistance(readings(v.metric).at(-1)!.odometer, prefs)} tank={openTank(v.metric)} prefs={prefs}
        suggestions={{ ...names, lastPrice: lastPrice === null ? null : fuelPrice(lastPrice, prefs) }}
        initial={{
          type, date: "", odometer: "", vendor: "", notes: "", volume: "", fullTank: true, missedPrevious: false,
          items: [{ categoryId: type === "fuel" ? "fuel" : category.id, description: type === "fuel" ? "" : (due?.name ?? ""), cost: "", back: false }],
          reminders: due ? { [due.id]: true } : {},
        }}
      />
    </>
  );
}
