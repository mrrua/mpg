import type { Metadata } from "next";
import { FormHead } from "@/components/form-head";
import { ReplacePlanner } from "@/components/replace-planner";
import { vehiclePage } from "@/lib/pages";
import { keepBasis } from "@/lib/replace";
import { defaultFilter, garageFor, getCategories } from "@/lib/store";
import { efficiencyValue, fromMetres, fromMilli, toMillilitres } from "@/lib/units";

export const metadata: Metadata = { title: "Keep or replace" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const v = garageFor(user.id).find((g) => g.id === vehicle.id)!;
  const known = keepBasis(v.metric, defaultFilter(getCategories(user.id)));
  const round = (n: number, to: number) => String(Math.round(n / to) * to);
  return (
    <>
      <FormHead v={vehicle} title="Keep or replace" />
      <ReplacePlanner
        car={{ name: v.name, paint: v.paint }} prefs={prefs}
        start={{
          distance: known.yearly ? round(fromMetres(known.yearly, prefs.distanceUnit), 100) : "",
          price: known.price ? fromMilli(known.price * toMillilitres(1, prefs.volumeUnit)).toFixed(2) : "",
          use: known.use ? efficiencyValue(1, known.use, prefs).toFixed(1) : "",
          other: known.other ? round(fromMilli(known.other), 10) : "",
        }}
      />
    </>
  );
}
