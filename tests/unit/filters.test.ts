import { expect, test } from "vitest";
import { readFilters } from "@/lib/filters";

const cats = [{ id: "fuel", onByDefault: true }, { id: "sale", onByDefault: false }];
const read = (p: Record<string, string>) => readFilters(p, ["a", "b"], cats, "2026-12-27");

test("defaults, choices and an empty choice are different things", () => {
  expect(read({})).toMatchObject({ preset: "all", vehicles: ["a", "b"], categories: ["fuel"], range: { from: null, to: null } });
  expect(read({ v: "b,zzz", c: "sale" })).toMatchObject({ vehicles: ["b"], categories: ["sale"] });
  expect(read({ c: "" }).categories).toEqual([]);
});
test("ranges", () => {
  expect(read({ range: "12m" }).range).toEqual({ from: "2025-12-27", to: null });
  expect(read({ range: "last" }).range).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  expect(read({ range: "custom", from: "2026-02-01", to: "junk" }).range).toEqual({ from: "2026-02-01", to: null });
  expect(read({ range: "custom", from: "2026-02-31" }).range.from).toBeNull();
  expect(read({ range: "custom", from: "2026-03-01", to: "2026-02-01" })).toMatchObject({ swapped: true, range: { from: "2026-02-01", to: "2026-03-01" } });
});
