import { addDays, odometerAt, readings, type MetricVehicle, type Reading } from "./metrics";
import { formatDate, formatDistance, fromMetres, toMetres, type Prefs } from "./units";

export type Reminder = {
  id: string; name: string;
  /** Metres, months, or both. Whichever comes first counts. */
  everyDistance: number | null; everyMonths: number | null;
  lastDate: string | null; lastOdometer: number | null;
  createdOn: string;
};
type Entry = {
  date: string; odometer: number | null; items: { description: string | null; categoryId: string }[];
  /** What the person said about each reminder, by its id. */
  reminders?: Record<string, boolean>;
};
export type Match = { date: string; odometer: number | null; categoryId: string };

export type ReminderState = {
  id: string; name: string;
  state: "over" | "soon" | "later";
  last: { date: string; odometer: number; logged: boolean };
  /** The reading it's due at, and how far that is from the estimate for today. */
  dueOdometer: number | null; left: number | null;
  /** From the last reading written down, so it's never past due on a guess. */
  passedBy: number;
  dueDate: string | null;
  /** Whether time or distance runs out first. */
  by: "time" | "distance";
  /** The date is worked out from recent driving, not fixed. */
  estimated: boolean;
  /** How much of the interval is gone, 0 to 1. */
  used: number;
};

const SOON_DAYS = 30;
const SOON_DISTANCE = 800_000;
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Whether every word of a name turns up in a longer text, in any order. */
export function mentions(text: string, name: string): boolean {
  const found = new Set(words(text));
  const wanted = words(name);
  return wanted.length > 0 && wanted.every((w) => found.has(w));
}

/** The newest entry where the reminder was ticked. Where nobody said, one that mentions it by name: “Oil change” is found in “Oil and filter change”. */
export function lastMatch({ id, name }: { id?: string | null; name: string }, entries: Entry[]): Match | null {
  let best: Match | null = null;
  for (const e of entries) {
    if (best && e.date <= best.date) continue;
    const said = id ? e.reminders?.[id] : undefined;
    if (said === false) continue;
    const item = e.items.find((i) => i.description && mentions(i.description, name)) ?? (said ? e.items[0] : undefined);
    if (item) best = { date: e.date, odometer: e.odometer, categoryId: item.categoryId };
  }
  return best;
}

/** The same day some months on, or that month's last day when it's shorter. */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const end = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, end))).toISOString().slice(0, 10);
}

/** Metres a day over the last six months of readings. Null when there's too little to go on, or it's too old. */
export function drivingRate(list: Reading[], today: string): number | null {
  const last = list[list.length - 1];
  if (daysBetween(last.date, today) > 90) return null;
  const since = addDays(last.date, -180);
  const from = since > list[0].date ? since : list[0].date;
  const days = daysBetween(from, last.date);
  const distance = last.odometer - odometerAt(list, from);
  return days >= 14 && distance > 0 ? distance / days : null;
}

export function reminderState(r: Reminder, metric: MetricVehicle, entries: Entry[], today: string): ReminderState {
  const list = readings(metric);
  const now = list[list.length - 1];
  const rate = drivingRate(list, today);
  const match = lastMatch(r, entries);
  const logged = !!match && (!r.lastDate || match.date >= r.lastDate);
  const date = logged ? match.date : (r.lastDate ?? r.createdOn);
  const last = { date, logged, odometer: (logged ? match.odometer : r.lastOdometer) ?? odometerAt(list, date) };

  let dueOdometer: number | null = null, left: number | null = null, passedBy = 0, byDistance: string | null = null, usedDistance = 0;
  if (r.everyDistance) {
    dueOdometer = last.odometer + r.everyDistance;
    const guess = now.odometer + (rate ?? 0) * Math.max(0, daysBetween(now.date, today));
    left = dueOdometer - guess;
    passedBy = Math.max(0, now.odometer - dueOdometer);
    usedDistance = (guess - last.odometer) / r.everyDistance;
    const days = rate ? Math.ceil(left / rate) : null;
    // Ten years out isn't a useful guess.
    if (days !== null && days < 3650) byDistance = addDays(today, Math.max(0, days));
  }
  const byTime = r.everyMonths ? addMonths(last.date, r.everyMonths) : null;
  const usedTime = byTime ? daysBetween(last.date, today) / Math.max(1, daysBetween(last.date, byTime)) : 0;

  const by = !byTime ? "distance" : passedBy > 0 && byTime >= today ? "distance" : byDistance && byDistance < byTime ? "distance" : "time";
  const dueDate = by === "time" ? byTime : byDistance;
  const over = passedBy > 0 || (byTime !== null && byTime < today);
  const soon = (dueDate !== null && daysBetween(today, dueDate) <= SOON_DAYS)
    // A short interval isn't “soon” from the day it starts.
    || (left !== null && left <= Math.min(SOON_DISTANCE, r.everyDistance! / 4));
  return {
    id: r.id, name: r.name, last, dueOdometer, left, passedBy, dueDate, by,
    state: over ? "over" : soon ? "soon" : "later",
    estimated: by === "distance",
    used: Math.min(1, Math.max(0, usedDistance, usedTime)),
  };
}

const RANK = { over: 0, soon: 1, later: 2 };
/** Most pressing first. */
export const reminderStates = (v: { metric: MetricVehicle; events: Entry[]; reminders: Reminder[] }, today: string) =>
  v.reminders
    .map((r) => reminderState(r, v.metric, v.events, today))
    .sort((a, b) => RANK[a.state] - RANK[b.state] || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9") || b.used - a.used);

/** “Due in about 1,240 mi, around Mar 14, 2027” */
export function reminderText(s: ReminderState, p: Prefs): string {
  if (s.passedBy > 0 && s.by === "distance") return `Overdue by ${formatDistance(s.passedBy, p)}`;
  if (s.by === "time") {
    if (s.state === "over") return `Was due ${formatDate(s.dueDate!)}`;
    return `Due ${formatDate(s.dueDate!)}${s.dueOdometer === null ? "" : `, or at ${formatDistance(s.dueOdometer, p)} if that’s sooner`}`;
  }
  if (!s.dueDate) return `Due at ${formatDistance(s.dueOdometer!, p)}`;
  // To the nearest ten, since it's an estimate.
  const left = Math.round(fromMetres(s.left!, p.distanceUnit) / 10) * 10;
  if (left <= 0) return `Due about now, at ${formatDistance(s.dueOdometer!, p)}`;
  return `Due in about ${formatDistance(toMetres(left, p.distanceUnit), p)}, around ${formatDate(s.dueDate)}`;
}

const escape = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
/** Calendar files cap a line at 75 bytes; longer ones continue on the next, after a space. */
function fold(line: string) {
  const out = [""];
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 74) { out.push(" "); size = 1; }
    out[out.length - 1] += ch;
    size += n;
  }
  return out.join("\r\n");
}

/** An all-day calendar event with an alert at 9 that morning. The same reminder keeps the same id, so adding it again can update it. */
export function calendarFile(s: ReminderState, car: string, p: Prefs, now: Date): string | null {
  if (!s.dueDate) return null;
  const day = (iso: string) => iso.replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mpg//Reminders//EN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${s.id}@mpg`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `SEQUENCE:${Math.floor(now.getTime() / 60_000)}`,
    `DTSTART;VALUE=DATE:${day(s.dueDate)}`, `DTEND;VALUE=DATE:${day(addDays(s.dueDate, 1))}`,
    `SUMMARY:${escape(`${s.name}: ${car}`)}`,
    `DESCRIPTION:${escape(`${s.estimated ? "Date estimated from recent driving. " : ""}${s.dueOdometer === null ? "" : `Due at ${formatDistance(s.dueOdometer, p)}.`}`.trim())}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(s.name)}`, "TRIGGER:PT9H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
