import type { Metadata } from "next";
import { BackLink } from "@/components/chrome";
import { entryTitle } from "@/components/entry-list";
import { RestoreButton } from "@/components/restore-button";
import { requireUser } from "@/lib/auth";
import { datesFor, deletedFor, getCategories, getPrefs, KEPT_DAYS, type Deleted } from "@/lib/store";
import { formatDate, formatMoney } from "@/lib/units";

export const metadata: Metadata = { title: "Recently deleted" };
const PAGE = 100;

export default async function Page() {
  const user = await requireUser();
  const prefs = getPrefs(user.id);
  const categories = getCategories(user.id);
  const cats = { names: new Map(categories.map((c) => [c.id, c.name])), credit: new Set(categories.filter((c) => c.credit).map((c) => c.id)) };
  const dateOf = datesFor(user.id);
  const all = deletedFor(user.id);
  const title = (d: Deleted) => d.kind === "vehicle" ? d.car : d.kind === "import" ? d.fileName : entryTitle(d, cats);
  const about = (d: Deleted) => d.kind === "vehicle" ? "The vehicle and its whole history"
    : d.kind === "import" ? `${d.car}, ${d.entries} imported ${d.entries === 1 ? "entry" : "entries"}`
    : `${d.car}, ${formatDate(d.date)}, ${formatMoney(d.items.reduce((n, i) => n + (cats.credit.has(i.categoryId) ? -i.cost : i.cost), 0), prefs)}`;
  return (
    <>
      <BackLink href="/settings">Settings</BackLink>
      <h1 className="mt-1 mb-5">Recently deleted</h1>
      <section className="panel p-5 sm:p-7 lg:max-w-3xl">
        <p className="text-muted">{all.length ? `Anything here can be brought back. It’s removed for good ${KEPT_DAYS} days after it was deleted.` : `Nothing deleted in the last ${KEPT_DAYS} days.`}</p>
        {all.length > 0 && (
          <ul className="mt-3 divide-y divide-line">
            {all.slice(0, PAGE).map((d) => (
              <li key={`${d.kind}-${d.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 last:pb-0">
                <div className="min-w-0 flex-1 basis-48">
                  <h2 className="text-base font-bold break-words">{title(d)}</h2>
                  <p className="text-sm break-words text-muted">{about(d)}</p>
                  <p className="text-sm text-muted">Deleted {formatDate(dateOf(d.at))}{d.by && ` by ${d.by}`}</p>
                </div>
                <RestoreButton kind={d.kind} vehicleId={d.vehicleId} id={d.id} name={title(d)} />
              </li>
            ))}
            {all.length > PAGE && <li className="pt-4 text-muted">and {all.length - PAGE} older</li>}
          </ul>
        )}
      </section>
    </>
  );
}
