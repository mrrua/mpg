import type { Metadata } from "next";
import { FormHead } from "@/components/form-head";
import { ReminderForm } from "@/components/reminder-form";
import { readings } from "@/lib/metrics";
import { vehiclePage } from "@/lib/pages";
import { garageFor } from "@/lib/store";
import { distanceInput } from "@/lib/units";

export const metadata: Metadata = { title: "Add a reminder" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const v = garageFor(user.id).find((g) => g.id === vehicle.id)!;
  return (
    <>
      <FormHead v={vehicle} title="Add a reminder" />
      <ReminderForm
        vehicleId={v.id} reminderId={null} prefs={prefs}
        entries={v.events.map(({ date, odometer, items, reminders }) => ({ date, odometer, items, reminders }))}
        initial={{ name: "", everyDistance: "", everyMonths: "", date: "", odometer: distanceInput(readings(v.metric).at(-1)!.odometer, prefs.distanceUnit), own: false }}
      />
    </>
  );
}
