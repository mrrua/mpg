"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveReminder } from "@/lib/actions";
import { lastMatch } from "@/lib/reminders";
import { formatDate, formatDistance, type Prefs } from "@/lib/units";
import { announce } from "./saved-note";
import { useToday } from "./use-today";
import { useKept } from "./use-kept";
import { useUnsaved } from "./use-unsaved";
import { Answer, ErrorNote, Field, Submit, useSave } from "./ui";

const IDEAS = ["Oil change", "Tire rotation", "Brake check", "Inspection", "Registration", "Insurance"];

export function ReminderForm({ vehicleId, reminderId, initial, entries, prefs }: {
  vehicleId: string; reminderId: string | null; prefs: Prefs;
  initial: { name: string; everyDistance: string; everyMonths: string; date: string; odometer: string; /** The last time was typed in, not found in the history. */ own: boolean };
  entries: Parameters<typeof lastMatch>[1];
}) {
  const [v, setV] = useState(initial);
  const { pending, problem, save } = useSave();
  const router = useRouter();
  const { touch, leave } = useUnsaved();
  const back = `/vehicles/${vehicleId}`;
  useToday(!initial.date, (d) => setV((o) => (o.date ? o : { ...o, date: d })));
  useKept(v, (kept) => { setV({ ...initial, ...kept }); touch(); });
  const text = (k: "name" | "everyDistance" | "everyMonths" | "date" | "odometer") => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  const match = lastMatch({ id: reminderId, name: v.name }, entries);
  const found = match && !v.own;

  return (
    <form className="mt-4 lg:max-w-3xl" onChange={touch} onSubmit={async (e) => {
      e.preventDefault();
      const { name, everyDistance, everyMonths, date, odometer } = v;
      if (!(await save(() => saveReminder(vehicleId, reminderId, { name, everyDistance, everyMonths, last: found ? null : { date, odometer } })))) return;
      announce(reminderId ? "Changes saved" : "Reminder added");
      leave(() => router.push(back));
    }}>
      <div className="panel space-y-6 p-5 sm:p-7">
        <div>
          <Field label="What’s it for?" required maxLength={60} autoComplete="off" {...text("name")} />
          {!reminderId && (
            <div className="mt-3 flex flex-wrap gap-2">
              {IDEAS.map((name) => <button key={name} type="button" className="btn min-h-11 px-3.5 text-sm" aria-pressed={v.name === name} onClick={() => { touch(); setV({ ...v, name }); }}>{name}</button>)}
            </div>
          )}
        </div>
        <fieldset>
          <legend className="mb-1 text-lg font-bold">How often</legend>
          <p className="mb-3 text-muted">Fill in one or both. With both, whichever comes first counts. Your owner’s manual lists the service intervals.</p>
          <div className="grid grid-cols-2 items-end gap-4">
            <Field label="Every" suffix={prefs.distanceUnit} inputMode="decimal" autoComplete="off" {...text("everyDistance")} />
            <Field label="Every" suffix="months" inputMode="numeric" autoComplete="off" {...text("everyMonths")} />
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-lg font-bold">Last time</legend>
          {found ? (
            <>
              <p>{formatDate(match.date)}{match.odometer !== null && `, ${formatDistance(match.odometer, prefs)}`}, from your history.</p>
              <button type="button" className="link link-tap mt-3" onClick={() => setV({ ...v, own: true })}>It’s been done since then</button>
            </>
          ) : (
            <>
              <p className="mb-3 text-muted">Not sure? Leave this as it is to count from today.</p>
              <div className="grid items-end gap-4 min-[360px]:grid-cols-2">
                {/* Today's reading doesn't go with an earlier date, so it's cleared unless it was changed. */}
                <Field label="Date" type="date" required value={v.date} onChange={(e) => setV({ ...v, date: e.target.value, odometer: v.odometer === initial.odometer ? "" : v.odometer })} />
                <Field label="Odometer" suffix={prefs.distanceUnit} inputMode="decimal" autoComplete="off" {...text("odometer")} />
              </div>
              {!v.odometer && <p className="mt-2 text-sm text-muted">Leave the odometer blank and it’s worked out from the readings around that date.</p>}
              {match && <button type="button" className="link link-tap mt-4" onClick={() => setV({ ...v, own: false })}>Use {formatDate(match.date)} from my history</button>}
            </>
          )}
        </fieldset>
        <p className="border-t border-line pt-4 text-muted">It starts over when you tick it on an entry. It’s ticked for you when the description has {v.name.trim() ? <strong className="break-words text-ink">{v.name.trim()}</strong> : "this name"} in it.</p>
      </div>
      <Answer to={problem}><ErrorNote>{problem?.error}</ErrorNote></Answer>
      <div className="glass save-bar mt-4">
        <Submit className="btn btn-main min-h-14 flex-1 text-lg" pending={pending} busy="Saving">{reminderId ? "Save changes" : "Add reminder"}</Submit>
        <Link className="btn min-h-14" href={back}>Cancel</Link>
      </div>
    </form>
  );
}
