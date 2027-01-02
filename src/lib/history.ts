import type { EventRecord } from "./store";

export const HISTORY_TYPES = [
  { key: "all", label: "All" },
  { key: "fuel", label: "Fill-ups" },
  { key: "service", label: "Service" },
  { key: "expense", label: "Other costs" },
] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number]["key"];

type Searched = Pick<EventRecord, "type" | "vendor" | "notes"> & { items: { categoryId: string; description: string | null }[] };
const plain = (s: string) => s.toLowerCase().replaceAll("’", "'").normalize("NFD").replace(/\p{M}/gu, "");

/** Entries of one type with every word of the search somewhere in them: descriptions, categories, the shop or the notes. */
export function searchHistory<E extends Searched>(events: E[], q: string, type: HistoryType, names: Map<string, string>): E[] {
  const wanted = plain(q).split(/\s+/).filter(Boolean);
  return events.filter((e) => {
    if (type !== "all" && e.type !== type) return false;
    if (!wanted.length) return true;
    const text = plain([e.type === "fuel" && "Fill-up", e.vendor, e.notes, ...e.items.flatMap((i) => [i.description, names.get(i.categoryId)])].filter(Boolean).join("\n"));
    return wanted.every((w) => text.includes(w));
  });
}
