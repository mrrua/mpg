/** Whether this is a time zone the server knows, such as America/Los_Angeles. */
export function isTimeZone(s: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: s });
    return true;
  } catch {
    return false;
  }
}

/** The date somewhere at a given moment, as YYYY-MM-DD. Without a time zone it's UTC. */
export function dateIn(timeZone: string | null, at: Date): string {
  const part = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: timeZone ?? "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at).map((p) => [p.type, p.value]),
  );
  return `${part.year}-${part.month}-${part.day}`;
}
