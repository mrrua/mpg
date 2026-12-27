"use client";
import { setArchived } from "@/lib/actions";
import { ErrorNote, Submit, useSave } from "./ui";

export function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  const { pending, problem, save } = useSave();
  return (
    <div>
      <Submit className="btn" pending={pending} busy={archived ? "Moving" : "Archiving"} onClick={() => save(() => setArchived(id, !archived))}>{archived ? "Move back to garage" : "Archive vehicle"}</Submit>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}
