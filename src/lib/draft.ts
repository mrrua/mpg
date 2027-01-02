import type { EventInput } from "./actions";

type Values = Omit<EventInput, "confirmed">;
export type FuelBox = "volume" | "price" | "total";
/** A new entry as far as it's been typed. `parked` holds the lines of the other kind, fuel or not, in case the person switches back. */
export type Draft = { v: Values; price: string; touched: FuelBox[]; parked: Values["items"] | null };

const blank = (items: Values["items"]) => items.every((i) => !i.description.trim() && !i.cost.trim());

/** Moves what was typed to another car or type of entry. `fresh` is how that form would open, `categories` what it offers. */
export function carry(d: Draft, fresh: Values, categories: { id: string }[]): Draft {
  const fuel = fresh.type === "fuel";
  const sameKind = fuel === (d.v.type === "fuel");
  const from = sameKind ? d.v.items : d.parked;
  const known = new Set(categories.map((c) => c.id));
  const items = !from || (!fuel && blank(from) && from.length === 1) ? fresh.items
    : fuel ? from
    // Another car may not have every category.
    : from.map((i) => (known.has(i.categoryId) ? i : { ...i, categoryId: fresh.items[0].categoryId }));
  return { ...d, v: { ...d.v, type: fresh.type, items, reminders: { ...fresh.reminders, ...d.v.reminders } }, parked: sameKind ? d.parked : d.v.items };
}

/* Only ever set in the browser, by the form that's open. */
let open: { draft: Draft; switching: boolean } | null = null;
export const holdDraft = (draft: Draft) => { open = { draft, switching: open?.switching ?? false }; };
export const dropDraft = () => { open = null; };
/** Called when a link to another car or type is followed. Any other way out leaves the draft behind. */
export const switchDraft = () => { if (open) open.switching = true; };
export const settleDraft = () => { if (open) open.switching = false; };
export const heldDraft = () => (open?.switching ? open.draft : null);
