import { expect, test } from "vitest";
import {
  costPerDistance, distanceInput, efficiencyLabel, efficiencyValue, moneyInput, toMetres, toMilli, toMillilitres, volumeInput,
} from "@/lib/units";

test("what someone types comes back unchanged", () => {
  for (const u of ["mi", "km"] as const)
    for (const n of [0, 0.1, 45231, 123456.7, 299999.9]) expect(distanceInput(toMetres(n, u), u)).toBe(String(n));
  for (const u of ["gal_us", "gal_uk", "l"] as const)
    for (const n of [0.001, 9.999, 12.345, 60.123]) expect(volumeInput(toMillilitres(n, u), u)).toBe(String(n));
  expect(moneyInput(toMilli(48.27))).toBe("48.27");
});

test("efficiency follows the chosen units", () => {
  const d = toMetres(300, "mi");
  const v = toMillilitres(10, "gal_us");
  const p = (distanceUnit: "mi" | "km", volumeUnit: "gal_us" | "gal_uk" | "l") => ({ distanceUnit, volumeUnit, currency: "USD" });
  expect(efficiencyValue(d, v, p("mi", "gal_us"))).toBeCloseTo(30, 2);
  expect(efficiencyValue(d, v, p("mi", "gal_uk"))).toBeCloseTo(36.03, 1);
  expect(efficiencyValue(d, v, p("km", "l"))).toBeCloseTo(7.84, 2);
  expect(efficiencyLabel(p("km", "l"))).toBe("L/100 km");
  expect(efficiencyLabel(p("mi", "l"))).toBe("mi/L");
});

test("cost per distance", () => {
  expect(costPerDistance(toMilli(100) / toMetres(1000, "mi"), "mi")).toBeCloseTo(0.1, 5);
});
