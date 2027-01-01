type Logged = { type: string; date: string; createdAt: Date; vendor: string | null; items: { description: string | null; cost: number }[]; fuel: { volume: number } | null };

/** Most recent first, each once whatever its capitals, spelled as it was last time. */
function distinct(list: (string | null)[]): string[] {
  const out = new Map<string, string>();
  for (const s of list) {
    const name = s?.trim();
    if (name && !out.has(name.toLowerCase())) out.set(name.toLowerCase(), name);
  }
  return [...out.values()];
}

const MOST = 50;
const CHIPS = 3;

/** Names used before, so they're quick to enter and always spelled the same. This car's come first, then the person's other cars. */
export function suggest(car: Logged[], others: Logged[], type: string) {
  const recent = (list: Logged[]) => list.filter((e) => (e.type === "fuel") === (type === "fuel"))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime());
  const [mine, rest] = [recent(car), recent(others)];
  const all = [...mine.filter((e) => e.type === type), ...mine.filter((e) => e.type !== type), ...rest.filter((e) => e.type === type)];
  const paid = type === "fuel" ? mine.find((e) => e.fuel && e.fuel.volume > 0 && e.items.some((i) => i.cost > 0)) : undefined;
  const vendors = distinct(all.map((e) => e.vendor)).slice(0, MOST);
  return {
    vendors,
    chips: type === "fuel" ? (distinct(mine.map((e) => e.vendor)).length ? distinct(mine.map((e) => e.vendor)) : vendors).slice(0, CHIPS) : [],
    descriptions: type === "fuel" ? [] : distinct(all.flatMap((e) => e.items.map((i) => i.description))).slice(0, MOST),
    /** Thousandths per millilitre, the last time fuel for this car cost something. */
    lastPrice: paid ? paid.items.reduce((n, i) => n + i.cost, 0) / paid.fuel!.volume : null,
  };
}
export type Suggestions = { vendors: string[]; chips: string[]; descriptions: string[]; lastPrice: string | null };
