import Link from "next/link";
import type { EventRecord } from "@/lib/store";
import { formatMoney, type Prefs } from "@/lib/units";
import { LinkHint } from "./chrome";
import { Icon } from "./icons";

export type EntryNames = { names: Map<string, string>; credit: Set<string> };

export const entryTitle = (e: { type: string; items: { categoryId: string; description: string | null }[] }, { names }: EntryNames) =>
  e.type === "fuel" ? "Fill-up" : e.items.map((i) => i.description || names.get(i.categoryId) || "Entry").join(", ");
export const entryTotal = (e: EventRecord, { credit }: EntryNames) =>
  e.items.reduce((n, i) => n + (credit.has(i.categoryId) ? -i.cost : i.cost), 0);

const TINT = { fuel: 1, service: 2, expense: 7 } as const;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

export function EntryRow({ e, detail, aside, cats, prefs, className }: { className?: string; e: EventRecord; detail: string; aside?: string; cats: EntryNames; prefs: Prefs }) {
  const tint = `var(--s${TINT[e.type]})`;
  return (
    <li className={className}>
      <Link href={`/vehicles/${e.vehicleId}/events/${e.id}`} className="relative -mx-3 flex items-center gap-3.5 rounded-2xl px-3 py-2.5 hover:bg-sunken">
        <span className="grid size-11 flex-none place-items-center rounded-[13px]" style={{ background: `color-mix(in srgb, ${tint} 17%, var(--surface))` }}><Icon name={e.type} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold break-words">{entryTitle(e, cats)}</span>
          <span className="block text-sm break-words text-muted">{[day(e.date), e.items.some((i) => i.cost < 0) && "money back", detail].filter(Boolean).join(", ")}</span>
        </span>
        <span className="flex-none text-right">
          <span className="num block font-bold">{formatMoney(entryTotal(e, cats), prefs)}</span>
          {aside && <span className="num block text-sm text-muted">{aside}</span>}
        </span>
        <LinkHint />
      </Link>
    </li>
  );
}
