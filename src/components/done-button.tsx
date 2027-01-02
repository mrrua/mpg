"use client";
import { markReminderDone, unmarkReminderDone } from "@/lib/actions";
import { announce } from "./saved-note";
import { ErrorNote, useSave } from "./ui";

/** Starts a reminder over from today, for work that isn't worth an entry. */
export function DoneButton({ vehicleId, id, name }: { vehicleId: string; id: string; name: string }) {
  const { pending, problem, save } = useSave();
  return (
    <>
      <button type="button" className="link link-tap" disabled={pending} aria-label={`Mark ${name} as done today`} onClick={async () => {
        const r = await save(() => markReminderDone(vehicleId, id));
        if (r) announce(`${name} starts over from today`, () => unmarkReminderDone(vehicleId, id, r.before));
      }}>Done today</button>
      {problem && <ErrorNote>{problem.error}</ErrorNote>}
    </>
  );
}
