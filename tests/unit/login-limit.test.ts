import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mpg-test-"));
process.env.CARAVELA_DATA = dir;
let limit: typeof import("@/lib/login-limit");
beforeAll(async () => {
  (await import("../../scripts/migrate.mjs" as string)).runMigrations();
  limit = await import("@/lib/login-limit");
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const MIN = 60_000;

test("ten tries are free, then each waits longer, up to 15 minutes", () => {
  const key = limit.attemptKey("Ann@example.com");
  expect(key).toBe(limit.attemptKey("ann@example.com"));
  let now = 1_800_000_000_000;
  for (let i = 0; i < 10; i++) expect(limit.startAttempt(key, now)).toBe(0);
  for (const wait of [1, 2, 4, 8, 15, 15]) {
    expect(limit.startAttempt(key, now)).toBe(wait * MIN);
    // Being refused doesn't make the wait any longer.
    expect(limit.startAttempt(key, now + wait * MIN - 1)).toBe(1);
    now += wait * MIN;
    expect(limit.startAttempt(key, now)).toBe(0);
  }
  expect(limit.startAttempt(key, now + 24 * 60 * MIN + 1)).toBe(0);
  expect(limit.startAttempt(key, now + 24 * 60 * MIN + 1)).toBe(0);
});

test("a known device and other accounts aren't held up, and the right password clears the count", () => {
  const now = 1_900_000_000_000;
  const key = limit.attemptKey("bob@example.com");
  for (let i = 0; i < 10; i++) limit.startAttempt(key, now);
  expect(limit.startAttempt(key, now)).toBeGreaterThan(0);
  expect(limit.startAttempt(limit.attemptKey("bob@example.com", "phone"), now)).toBe(0);
  expect(limit.startAttempt(limit.attemptKey("cat@example.com"), now)).toBe(0);
  limit.clearAttempts(key);
  expect(limit.startAttempt(key, now)).toBe(0);
});
