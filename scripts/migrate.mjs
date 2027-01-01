import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { backup } from "./backup.mjs";
import { databasePath } from "./paths.mjs";

export function runMigrations(file = databasePath()) {
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
  // An update that changes the tables starts from a copy that can be gone back to.
  const { entries } = JSON.parse(fs.readFileSync(path.join(folder, "meta/_journal.json"), "utf8"));
  const existing = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name = '__drizzle_migrations'").get();
  const done = existing ? (sqlite.prepare("SELECT max(created_at) AS at FROM __drizzle_migrations").get().at ?? 0) : 0;
  if (done && entries.some((e) => e.when > done)) {
    try {
      console.log(`Copied the database before updating it: ${backup("before", file)}`);
    } catch (e) {
      console.error("Couldn't copy the database before updating it:", e instanceof Error ? e.message : e);
    }
  }
  migrate(drizzle(sqlite), { migrationsFolder: folder });
  sqlite.close();
  return file;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Database ready: ${runMigrations()}`);
