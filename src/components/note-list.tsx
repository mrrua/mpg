import Link from "next/link";
import type { Note } from "@/lib/notes";

/** In the garage each note names its car and opens it. */
export function NoteList({ notes }: { notes: (Note & { car?: string; href?: string })[] }) {
  return (
    <ul className="mt-1 divide-y divide-line">
      {notes.map((n) => (
        <li key={`${n.href}-${n.key}`} className="py-3.5 last:pb-0">
          <h3 className="font-bold break-words">{n.car && n.href ? <><Link className="link" href={n.href}>{n.car}</Link>: </> : null}{n.title}</h3>
          <p className="mt-0.5 max-w-prose text-muted">{n.text}</p>
        </li>
      ))}
    </ul>
  );
}
