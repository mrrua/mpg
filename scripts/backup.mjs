import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { databasePath } from "./paths.mjs";

const DAY = 86_400_000;
/** How many of each kind are kept. */
const KEEP = { daily: 7, before: 3 };
const folder = (file) => path.join(path.dirname(file), "backups");
const list = (file, kind) =>
  (fs.existsSync(folder(file)) ? fs.readdirSync(folder(file)) : []).filter((f) => f.startsWith(`${kind}-`) && f.endsWith(".db")).sort();

/** Writes a whole copy of the database, including changes still waiting in mpg.db-wal. Safe while the app is running.
 * It only gets its final name once it's complete, so a half-written copy is never mistaken for a good one. */
export function backup(kind, file = databasePath(), now = new Date()) {
  fs.mkdirSync(folder(file), { recursive: true, mode: 0o700 });
  const to = path.join(folder(file), `${kind}-${now.toISOString().slice(0, 19).replace(/:/g, "-")}.db`);
  const part = `${to}.part`;
  fs.rmSync(part, { force: true });
  const sqlite = new Database(file);
  try {
    sqlite.pragma("busy_timeout = 5000");
    sqlite.prepare("VACUUM INTO ?").run(part);
  } finally {
    sqlite.close();
  }
  fs.chmodSync(part, 0o600);
  fs.renameSync(part, to);
  for (const old of list(file, kind).slice(0, -KEEP[kind])) fs.rmSync(path.join(folder(file), old));
  return to;
}

/** Removes what was deleted more than 30 days ago. The app stops showing it then too. */
export function purge(file = databasePath(), now = Date.now()) {
  const sqlite = new Database(file);
  try {
    sqlite.pragma("busy_timeout = 5000");
    sqlite.pragma("foreign_keys = ON");
    sqlite.transaction(() => {
      for (const table of ["vehicles", "imports", "events"]) sqlite.prepare(`DELETE FROM ${table} WHERE deleted_at < ?`).run(now - 30 * DAY);
    })();
  } finally {
    sqlite.close();
  }
}

/** Once a day: clear out old deletions, then take a copy. A problem is logged and tried again an hour later. */
export function daily(file = databasePath(), now = new Date()) {
  const last = list(file, "daily").at(-1);
  const taken = last ? fs.statSync(path.join(folder(file), last)).mtimeMs : 0;
  if (now.getTime() - taken < DAY - 60_000) return null;
  purge(file, now.getTime());
  // Copies hold deleted accounts too, so none is kept much longer than a month.
  for (const f of list(file, "before")) if (now.getTime() - fs.statSync(path.join(folder(file), f)).mtimeMs > 30 * DAY) fs.rmSync(path.join(folder(file), f));
  return backup("daily", file, now);
}
