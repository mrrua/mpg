import fs from "node:fs";
import path from "node:path";

/** @returns {string} the SQLite file, creating its folder if needed */
export function databasePath() {
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.CARAVELA_DATA || "data");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "mpg.db");
}
