import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { garageFor } from "@/lib/store";

/** The log button from anywhere: opens a fill-up for the car used last. Switching cars is one tap there. */
export default async function Log() {
  const garage = garageFor((await requireUser()).id).filter((v) => !v.archived);
  if (!garage.length) redirect("/vehicles/new");
  const latest = (v: (typeof garage)[number]) => Math.max(0, ...v.events.map((e) => e.createdAt.getTime()));
  const last = garage.reduce((a, b) => (latest(b) > latest(a) ? b : a));
  redirect(`/vehicles/${last.id}/events/new`);
}
