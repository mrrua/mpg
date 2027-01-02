import type { Metadata } from "next";
import { SaleReport } from "@/components/sale-report";
import { SERVICE_CATEGORIES } from "@/lib/csv";
import { readings } from "@/lib/metrics";
import { vehiclePage } from "@/lib/pages";
import { defaultFilter, garageFor, getCategories } from "@/lib/store";
import { summarize } from "@/lib/summary";
import { formatDate, formatDistance, formatMoney } from "@/lib/units";

type Props = { params: Promise<{ id: string }> };

/** The title becomes the file name when it's saved as a PDF. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Service history, ${(await vehiclePage(params)).vehicle.name}` };
}

export default async function Page({ params }: Props) {
  const { user, vehicle, prefs } = await vehiclePage(params);
  const cats = getCategories(user.id, vehicle.id);
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const v = garageFor(user.id).find((g) => g.id === vehicle.id)!;
  const list = readings(v.metric);
  const s = summarize(v.metric, defaultFilter(cats), prefs);
  const work = v.events.flatMap((e) => {
    // Bills such as insurance are the owner's business, not part of the car's history.
    const items = e.type === "service" ? e.items : e.items.filter((i) => SERVICE_CATEGORIES.has(i.categoryId));
    // A refund lowers what the work cost, but isn't work itself.
    const work = items.filter((i) => i.cost >= 0);
    if (!work.length) return [];
    return [{
      id: e.id, date: formatDate(e.date), odometer: e.odometer === null ? null : formatDistance(e.odometer, prefs), shop: e.vendor,
      done: work.map((i) => i.description || names.get(i.categoryId)!), cost: formatMoney(items.reduce((n, i) => n + i.cost, 0), prefs),
    }];
  });
  return (
    <SaleReport
      id={v.id} name={v.name} car={[v.year, v.make, v.model].filter(Boolean).join(" ")} plate={v.plate} body={v.body} paint={v.paint} work={work}
      odometer={{ now: formatDistance(list.at(-1)!.odometer, prefs), on: formatDate(list.at(-1)!.date) }}
      since={{ date: formatDate(list[0].date), odometer: formatDistance(list[0].odometer, prefs) }}
      economy={s.averageEfficiency} tanks={s.segments.size}
    />
  );
}
