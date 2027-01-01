// Production start: check settings, bring the database up to date, then serve.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { daily } from "./backup.mjs";
import { checkMail } from "./check-mail.mjs";
import { runMigrations } from "./migrate.mjs";

const missing = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL"].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required setting: ${missing.join(", ")}`);
  process.exit(1);
}

console.log(`Database ready: ${runMigrations()}`);

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = process.env.PORT || "3000";
// The Docker image has Next.js's small server. Anywhere else this is the project folder after `npm run build`.
const small = path.join(root, "server.js");
const server = fs.existsSync(small) ? [small] : [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "0.0.0.0", "-p", port];
// Docker sets HOSTNAME to the container's id, and the small server would listen only there.
const child = spawn(process.execPath, server, { cwd: root, stdio: "inherit", env: { ...process.env, NODE_ENV: "production", HOSTNAME: "0.0.0.0", PORT: port } });
// Alongside the server, so a slow answer never holds up the start.
checkMail().then((line) => console.log(line));
// In this process, so a copy never holds up the server.
function keepCopies() {
  try {
    const copy = daily();
    if (copy) console.log(`Daily copy of the database: ${copy}`);
  } catch (e) {
    console.error("The daily copy of the database failed:", e instanceof Error ? e.message : e);
  }
}
keepCopies();
setInterval(keepCopies, 3_600_000);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
