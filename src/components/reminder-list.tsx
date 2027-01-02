import Link from "next/link";
import { reminderText, type ReminderState } from "@/lib/reminders";
import { formatDate, formatDistance, type Prefs } from "@/lib/units";
import { LinkHint } from "./chrome";
import { DoneButton } from "./done-button";

export function ReminderList({ base, vehicleId, due, prefs }: { base: string; vehicleId: string; due: ReminderState[]; prefs: Prefs }) {
  return (
    <section className="panel p-5 sm:p-7">
      <div className="flex items-baseline justify-between gap-3">
        <h2>Reminders</h2>
        <Link className="link link-tap" href={`${base}/reminders/new`}>Add a reminder</Link>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {due.map((r) => (
          <li key={r.id} className="py-4 last:pb-0">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-bold break-words">{r.name}</h3>
                <p className={r.state === "over" ? "note-error" : r.state === "soon" ? "font-semibold" : "text-muted"}>{reminderText(r, prefs)}</p>
              </div>
              <Link className="btn min-h-11 flex-none px-4" href={`${base}/events/new?reminder=${r.id}`} aria-label={`Log ${r.name}`}>Log it<LinkHint /></Link>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken shadow-[inset_0_0_0_1px_var(--line)]" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${r.used * 100}%`, background: r.state === "over" ? "var(--danger)" : "var(--ink)" }} />
            </div>
            <p className="mt-2 text-sm text-muted">{r.last.logged ? "Last logged" : "Counting from"} {formatDate(r.last.date)}, {formatDistance(r.last.odometer, prefs)}</p>
            <p className="mt-1.5 flex flex-wrap gap-x-5 text-sm">
              <DoneButton vehicleId={vehicleId} id={r.id} name={r.name} />
              <Link className="link link-tap" href={`${base}/reminders/${r.id}/edit`} aria-label={`Edit ${r.name}`}>Edit</Link>
              {r.state !== "over" && r.dueDate && <a className="link link-tap" href={`/api/reminder-calendar?vehicle=${vehicleId}&reminder=${r.id}`} download aria-label={`Add ${r.name} to calendar`}>Add to calendar</a>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
