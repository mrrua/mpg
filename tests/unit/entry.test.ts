import { expect, test } from "vitest";
import { parseEntry } from "@/lib/entry";

test("typed numbers", () => {
  expect(parseEntry("45,231", "thousands")).toBe(45231);
  expect(parseEntry("1,234.50", "thousands")).toBe(1234.5);
  expect(parseEntry("1.234,50", "thousands")).toBe(1234.5);
  expect(parseEntry("48,27", "thousands")).toBe(48.27);
  expect(parseEntry("3,459", "decimal")).toBe(3.459);
  expect(parseEntry("$ 12.5", "decimal")).toBe(12.5);
  for (const bad of ["", "abc", "-4", "1.2.3"]) expect(parseEntry(bad, "decimal")).toBeNull();
});
