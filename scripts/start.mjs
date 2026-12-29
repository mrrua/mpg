// Production start: check settings, bring the database up to date, then serve.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkMail } from "./check-mail.mjs";
import { runMigrations } from "./migrate.mjs";

const missing = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL"].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required setting: ${missing.join(", ")}`);
  process.exit(1);
}

console.log(`Database ready: ${runMigrations()}`);

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const child = spawn(
  process.execPath,
  [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "0.0.0.0", "-p", process.env.PORT || "3000"],
  { cwd: root, stdio: "inherit", env: { ...process.env, NODE_ENV: "production" } },
);
// Alongside the server, so a slow answer never holds up the start.
checkMail().then((line) => console.log(line));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
