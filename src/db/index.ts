import "server-only";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { databasePath } from "../../scripts/paths.mjs";
import * as schema from "./schema";

function open() {
  const sqlite = new Database(databasePath());
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  return drizzle(sqlite, { schema });
}

// Kept on globalThis so dev reloads reuse one connection.
const store = globalThis as unknown as { mpgDb?: ReturnType<typeof open> };
export const db = (store.mpgDb ??= open());
