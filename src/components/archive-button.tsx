"use client";
import { setArchived } from "@/lib/actions";
import { ErrorNote, useSave } from "./ui";

export function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  const { pending, problem, save } = useSave();
  return (
    <div>
      <button className="btn" disabled={pending} onClick={() => save(() => setArchived(id, !archived))}>{archived ? "Move back to garage" : "Archive vehicle"}</button>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}
