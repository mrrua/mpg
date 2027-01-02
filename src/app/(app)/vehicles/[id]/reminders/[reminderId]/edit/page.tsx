import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormHead } from "@/components/form-head";
import { ReminderForm } from "@/components/reminder-form";
import { ConfirmButton } from "@/components/ui";
import { deleteReminder } from "@/lib/actions";
import { vehiclePage } from "@/lib/pages";
import { reminderState } from "@/lib/reminders";
import { datesFor, garageFor } from "@/lib/store";
import { distanceInput } from "@/lib/units";

export const metadata: Metadata = { title: "Edit reminder" };

export default async function Page({ params }: { params: Promise<{ id: string; reminderId: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const { reminderId } = await params;
  const v = garageFor(user.id).find((g) => g.id === vehicle.id)!;
  const r = v.reminders.find((x) => x.id === reminderId) ?? notFound();
  const { last } = reminderState(r, v.metric, v.events, datesFor(user.id)());
  return (
    <>
      <FormHead v={vehicle} title="Edit reminder" />
      <ReminderForm
        vehicleId={v.id} reminderId={r.id} prefs={prefs}
        entries={v.events.map(({ date, odometer, items, reminders }) => ({ date, odometer, items, reminders }))}
        initial={{
          name: r.name, everyDistance: r.everyDistance ? distanceInput(r.everyDistance, prefs.distanceUnit) : "", everyMonths: r.everyMonths ? String(r.everyMonths) : "",
          date: last.date, odometer: distanceInput(last.odometer, prefs.distanceUnit), own: !last.logged,
        }}
      />
      <div className="panel mt-4 p-5 sm:p-7 lg:max-w-3xl">
        <ConfirmButton label="Delete reminder" confirm="Delete it" question="Delete this reminder? Your history stays as it is." action={deleteReminder.bind(null, v.id, r.id)} after={`/vehicles/${v.id}`} />
      </div>
    </>
  );
}
