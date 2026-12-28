import { expect, test } from "vitest";
import { chartSlots, freshPaint } from "@/lib/looks";
import { formatUnitPrice } from "@/lib/units";

test("each vehicle gets its own chart color, near its paint where that's free", () => {
  const s = chartSlots([{ id: "a", paint: "blue" }, { id: "b", paint: "blue" }, { id: "c", paint: "white" }, { id: "d", paint: "orange" }]);
  expect(s.get("a")).toBe(1);
  expect(s.get("d")).toBe(2);
  expect(new Set(s.values()).size).toBe(4);
});
test("a ninth vehicle has no chart color left", () => {
  expect(chartSlots(Array.from({ length: 9 }, (_, i) => ({ id: String(i), paint: "black" }))).size).toBe(8);
});
test("new vehicles are offered a paint the garage doesn't have", () => {
  expect(freshPaint([])).toBe("blue");
  expect(freshPaint(["blue", "orange"])).toBe("green");
});
test("cost per mile reads as cents under a dollar", () => {
  expect(formatUnitPrice(0.2864, { currency: "USD" })).toBe("28.6¢");
  expect(formatUnitPrice(0.025, { currency: "USD" }, { short: true })).toBe("2.5¢");
  expect(formatUnitPrice(0.1, { currency: "USD" }, { short: true })).toBe("10¢");
  expect(formatUnitPrice(1.25, { currency: "USD" })).toBe("$1.250");
  expect(formatUnitPrice(0.2864, { currency: "EUR" })).toBe("€0.286");
  expect(formatUnitPrice(-0.05, { currency: "USD" })).toBe("-5.0¢");
});
