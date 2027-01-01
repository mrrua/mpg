"use client";
import { restore } from "@/lib/actions";
import { announce } from "./saved-note";
import { ErrorNote, Submit, useSave } from "./ui";

export function RestoreButton({ kind, vehicleId, id, name }: { kind: "entry" | "import" | "vehicle"; vehicleId: string; id: string; name: string }) {
  const { pending, problem, save } = useSave();
  return (
    <div>
      <Submit type="button" className="btn" aria-label={`Bring back ${name}`} pending={pending} busy="Bringing back" onClick={async () => {
        if (await save(() => restore(kind, vehicleId, id))) announce("Brought back");
      }}>Bring back</Submit>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}
