"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icons";

let show: (text: string) => void = () => {};
/** Says something was saved. It stays up while the next page opens. */
export const announce = (text: string) => show(text);

/** Lives in the layout, so it's already there to be read out when the text arrives. */
export function SavedNote() {
  const [note, setNote] = useState<{ text: string } | null>(null);
  useEffect(() => { show = (text) => setNote({ text }); return () => { show = () => {}; }; }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(t);
  }, [note]);
  return (
    <div role="status" data-testid="saved" className="pointer-events-none fixed inset-x-4 bottom-28 z-30 flex justify-center sm:bottom-8">
      {note && <p className="glass saved-note flex items-center gap-2.5 rounded-full py-3 pr-5 pl-4 font-bold [--clear:90%]"><Icon name="check" />{note.text}</p>}
    </div>
  );
}
