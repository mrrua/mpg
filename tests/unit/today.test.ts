import { expect, test } from "vitest";
import { dateIn, isTimeZone } from "@/lib/today";

test("8 pm in Los Angeles is still today", () => {
  const at = new Date("2026-03-02T04:00:00Z");
  expect(dateIn("America/Los_Angeles", at)).toBe("2026-03-01");
  expect(dateIn("Asia/Tokyo", at)).toBe("2026-03-02");
  expect(dateIn(null, at)).toBe("2026-03-02");
});
test("only real time zones", () => {
  expect(isTimeZone("America/Los_Angeles")).toBe(true);
  expect(isTimeZone("Mars/Base")).toBe(false);
  expect(isTimeZone("")).toBe(false);
});
