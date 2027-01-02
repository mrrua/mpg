"use client";
import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Result } from "@/lib/actions";
import { announce } from "./saved-note";
import { isKept, reloadKept } from "./use-kept";

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/** `options` are offered while typing, but anything can be entered. */
export function Field({ label, hint, suffix, options, ...props }: InputProps & { label: string; hint?: string; suffix?: string; options?: string[] }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}{suffix && <span className="font-normal text-muted"> ({suffix})</span>}</label>
      <input id={id} className="input" aria-describedby={hint ? `${id}-hint` : undefined} {...(options?.length ? { list: `${id}-options`, autoComplete: "off" } : {})} {...props} />
      {!!options?.length && <datalist id={`${id}-options`}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function Select({ label, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="input" {...props}>{children}</select>
    </div>
  );
}

export function Check({ label, ...props }: InputProps & { label: string }) {
  return <label className="check"><input type="checkbox" {...props} /><span>{label}</span></label>;
}

/** A page from before an update can't reach the new version's actions. */
const UPDATED = "mpg was updated while this page was open. Reload it, then try again.";

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  return (
    <div role="alert">
      {children && <p className="note-error">{children}{children === UPDATED && isKept() && " What you typed will still be here."}</p>}
      {children === UPDATED && <button type="button" className="btn mt-3" onClick={reloadKept}>Reload</button>}
    </div>
  );
}

/** A form's error, or a doubt about it that the person can overrule. */
export function Problem({ problem, pending, onConfirm }: { problem: { error: string; warning?: boolean } | null; pending: boolean; onConfirm: () => void }) {
  return (
    <Answer to={problem}>
      {problem?.warning
        ? (
          <div className="note-warn space-y-3" role="alert">
            {problem.error.split("\n").map((line) => <p key={line}>{line}</p>)}
            <button type="button" className="btn" disabled={pending} onClick={onConfirm}>It’s right, save it</button>
          </div>
        )
        : <ErrorNote>{problem?.error}</ErrorNote>}
    </Answer>
  );
}

/** Holds a form's error. The save button stays on screen on a phone, so its answer has to be brought there too. */
export function Answer({ to, children }: { to: unknown; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (to) box.current?.scrollIntoView({ block: "nearest" }); }, [to]);
  return <div ref={box} className="mt-4 scroll-mb-32">{children}</div>;
}

/** Runs a server action. What was typed stays put when it fails, so it can be sent again. */
export function useSave() {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<{ error: string; warning?: boolean } | null>(null);
  async function save<T extends object>(work: () => Promise<Result<T>>): Promise<({ ok: true } & T) | null> {
    setPending(true);
    setProblem(null);
    try {
      const r = await work();
      if (r.ok) return r;
      setProblem(r);
    } catch (e) {
      setProblem({ error: unstable_isUnrecognizedActionError(e) ? UPDATED : "That didn’t save. Check your connection and try again. What you typed is still here." });
    } finally {
      setPending(false);
    }
    return null;
  }
  return { pending, problem, save, clear: () => setProblem(null) };
}

/** Says what it's doing while it works, and can't be pressed twice. */
export function Submit({ pending, busy, className = "btn btn-main", disabled, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending: boolean; busy: string }) {
  return <button className={className} disabled={pending || disabled} {...props}>{pending ? `${busy}…` : children}</button>;
}

/** Asks once more, in place, before taking something away. With `undo`, a note afterwards offers to bring it back. */
export function ConfirmButton({ label, question, confirm, action, after, undo }: {
  label: string; question: string; confirm: string; action: () => Promise<Result>; after?: string; undo?: { said: string; action: () => Promise<Result> };
}) {
  const [asking, setAsking] = useState(false);
  const { pending, problem, save } = useSave();
  const router = useRouter();
  if (!asking) return <button type="button" className="btn btn-danger" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="space-y-3">
      <p>{question}</p>
      <div className="flex flex-wrap gap-3">
        <Submit
          type="button" className="btn btn-delete" pending={pending} busy="Removing"
          onClick={async () => {
            if (!(await save(action))) return;
            setAsking(false);
            if (undo) announce(undo.said, undo.action);
            if (after) router.push(after);
          }}
        >{confirm}</Submit>
        <button type="button" className="btn" autoFocus disabled={pending} onClick={() => setAsking(false)}>Keep it</button>
      </div>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}
