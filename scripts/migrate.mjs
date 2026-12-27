import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { databasePath } from "./paths.mjs";

export function runMigrations(file = databasePath()) {
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
  migrate(drizzle(sqlite), { migrationsFolder: folder });
  sqlite.close();
  return file;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Database ready: ${runMigrations()}`);
