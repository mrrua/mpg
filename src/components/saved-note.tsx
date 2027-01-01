"use client";
import { useEffect, useState } from "react";
import type { Result } from "@/lib/actions";
import { Icon } from "./icons";

type Undo = () => Promise<Result>;
let show: (text: string, undo?: Undo) => void = () => {};
/** Says something was saved. It stays up while the next page opens, and longer when there's something to undo. */
export const announce = (text: string, undo?: Undo) => show(text, undo);

/** Lives in the layout, so it's already there to be read out when the text arrives. */
export function SavedNote() {
  const [note, setNote] = useState<{ text: string; undo?: Undo } | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => { show = (text, undo) => setNote({ text, undo }); return () => { show = () => {}; }; }, []);
  useEffect(() => {
    if (!note || pending) return;
    const t = setTimeout(() => setNote(null), note.undo ? 12_000 : 6000);
    return () => clearTimeout(t);
  }, [note, pending]);
  async function undo() {
    setPending(true);
    try {
      const r = await note!.undo!();
      setNote({ text: r.ok ? "Brought back" : r.error });
    } catch {
      setNote({ text: "That didn’t work. Try again from Recently deleted, in Settings" });
    } finally {
      setPending(false);
    }
  }
  return (
    <div role="status" data-testid="saved" className="pointer-events-none fixed inset-x-4 bottom-28 z-30 flex justify-center sm:bottom-8">
      {note && (
        <div className="glass saved-note flex items-center gap-2.5 rounded-full py-3 pr-5 pl-4 font-bold [--clear:90%]">
          <Icon name="check" /><p>{note.text}</p>
          {note.undo && <button type="button" className="link pointer-events-auto -my-3 -mr-5 min-h-11 pr-5 pl-2" disabled={pending} onClick={undo}>{pending ? "Undoing…" : "Undo"}</button>}
        </div>
      )}
    </div>
  );
}
