import "server-only";
import { createHash } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Enough for anyone trying the passwords they remember. */
const FREE = 10;
const LONGEST = 15 * MINUTE;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
/** A device that has logged in to this account before counts by itself, so a stranger's tries can't shut its owner out. */
export const attemptKey = (email: string, device?: string | null) => hash(device ? `device:${device}` : `account:${email.toLowerCase()}`);

/** Counts a try before the password is checked, so many at once can't slip past. Returns how long to wait, or 0 to go ahead.
 * After the free tries the wait doubles up to 15 minutes. A day without tries starts over. */
export function startAttempt(key: string, now = Date.now()): number {
  return db.transaction((tx) => {
    tx.delete(loginAttempts).where(lt(loginAttempts.lastAt, new Date(now - DAY))).run();
    const row = tx.select().from(loginAttempts).where(eq(loginAttempts.key, key)).get();
    if (row) {
      const wait = row.count < FREE ? 0 : Math.min(LONGEST, MINUTE * 2 ** (row.count - FREE));
      const left = row.lastAt.getTime() + wait - now;
      if (left > 0 && wait) return left;
    }
    const next = { count: (row?.count ?? 0) + 1, lastAt: new Date(now) };
    tx.insert(loginAttempts).values({ key, ...next }).onConflictDoUpdate({ target: loginAttempts.key, set: next }).run();
    return 0;
  }, { behavior: "immediate" });
}

export const clearAttempts = (key: string) => void db.delete(loginAttempts).where(eq(loginAttempts.key, key)).run();
