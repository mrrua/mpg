/** One mile, cut into what it paid for. Widths are shares of the total. */
export type Part = { key: string; name: string; slot: number; share: number; each: string; total?: string };

export function MileBar({ parts, unit }: { parts: Part[]; unit: string }) {
  return (
    <div className="@container">
      <div className="flex h-10 gap-0.5 overflow-hidden rounded-[10px]" aria-hidden>
        {parts.map((p) => <span key={p.key} style={{ width: `${p.share * 100}%`, background: `var(--s${p.slot})` }} className="min-w-1" />)}
      </div>
      <ul className={`mt-4 grid gap-x-8 gap-y-2.5 ${parts.length > 2 ? "@xl:grid-cols-2" : ""}`}>
        {parts.map((p) => (
          <li key={p.key} className="flex items-baseline gap-2.5">
            <span className="size-3 flex-none translate-y-px rounded-[4px]" style={{ background: `var(--s${p.slot})` }} />
            <span className="min-w-0 flex-1 break-words">{p.name}</span>
            {p.total && <span className="num text-sm text-muted">{p.total}</span>}
            <span className="num min-w-14 text-right font-bold">{p.each}<span className="sr-only"> per {unit}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
