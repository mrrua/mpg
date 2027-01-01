import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, expect, test } from "vitest";
import { backup, daily } from "../../scripts/backup.mjs";
import { runMigrations } from "../../scripts/migrate.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mpg-test-"));
const file = path.join(dir, "mpg.db");
let live: Database.Database;
const add = (id: string) => live.prepare("INSERT INTO user (id, name, email, created_at, updated_at) VALUES (?, ?, ?, 0, 0)").run(id, id, id);
const copies = (kind: string) => fs.readdirSync(path.join(dir, "backups")).filter((f) => f.startsWith(kind));

beforeAll(() => {
  runMigrations(file);
  live = new Database(file);
  live.pragma("wal_autocheckpoint = 0");
});
afterAll(() => { live.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("a copy has changes that mpg.db alone doesn't, and can take its place", () => {
  add("ann");
  const plain = path.join(dir, "plain.db");
  fs.copyFileSync(file, plain);
  const people = (f: string) => { const d = new Database(f); const n = d.prepare("SELECT id FROM user").all().length; d.close(); return n; };
  expect(people(plain)).toBe(0);
  const copy = backup("daily", file);
  const restored = path.join(dir, "restored.db");
  fs.copyFileSync(copy, restored);
  expect(runMigrations(restored)).toBe(restored);
  expect(people(restored)).toBe(1);
  const d = new Database(restored);
  expect(d.pragma("integrity_check", { simple: true })).toBe("ok");
  expect(d.pragma("foreign_key_check")).toEqual([]);
  d.close();
  expect(fs.statSync(copy).mode & 0o077).toBe(0);
});

test("one copy a day, and a week of them", () => {
  expect(daily(file)).toBeNull();
  for (let i = 1; i <= 9; i++) backup("daily", file, new Date(Date.now() + i * 86_400_000));
  expect(copies("daily")).toHaveLength(7);
  expect(copies("daily").some((f) => f.endsWith(".part"))).toBe(false);
  expect(daily(file, new Date(Date.now() + 86_400_000))).not.toBeNull();
});

test("an update that changes the tables starts with a copy; a plain restart doesn't", () => {
  runMigrations(file);
  const before = () => (fs.existsSync(path.join(dir, "backups")) ? copies("before") : []);
  expect(before()).toEqual([]);
  const last = live.prepare("SELECT max(created_at) AS at FROM __drizzle_migrations").get() as { at: number };
  live.prepare("DELETE FROM __drizzle_migrations WHERE created_at = ?").run(last.at);
  // The change is there already, so running it again fails. The copy comes first.
  expect(() => runMigrations(file)).toThrow();
  expect(before()).toHaveLength(1);
});
