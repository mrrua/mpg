"use client";
import { useState } from "react";
import { deleteCategory, saveCategory, savePrefs } from "@/lib/actions";
import { CURRENCIES, DISTANCE_LABEL, VOLUME_LABEL, type Prefs } from "@/lib/units";
import { ErrorNote, Field, Select, Submit, useSave } from "./ui";

export function PrefsForm({ initial }: { initial: Prefs }) {
  const [p, setP] = useState(initial);
  const [saved, setSaved] = useState(false);
  const { pending, problem, save } = useSave();
  const bind = (k: keyof Prefs) => ({ value: p[k], onChange: (e: React.ChangeEvent<HTMLSelectElement>) => { setSaved(false); setP({ ...p, [k]: e.target.value } as Prefs); } });
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setSaved(!!(await save(() => savePrefs(p)))); }}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Select label="Distance" {...bind("distanceUnit")}>{Object.entries(DISTANCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select label="Fuel" {...bind("volumeUnit")}>{Object.entries(VOLUME_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select label="Currency" {...bind("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>
      </div>
      <p className="text-sm text-muted">Distance and fuel are converted for you. Changing currency only changes the symbol, not the amounts.</p>
      <ErrorNote>{problem?.error}</ErrorNote>
      <div className="flex items-center gap-4">
        <Submit pending={pending} busy="Saving">Save units</Submit>
        <p role="status">{saved && "Saved."}</p>
      </div>
    </form>
  );
}

export function Categories({ own, builtIn }: { own: { id: string; name: string }[]; builtIn: string[] }) {
  const [name, setName] = useState("");
  const { pending, problem, save } = useSave();
  return (
    <div className="space-y-4">
      <p>Everyone has {new Intl.ListFormat("en-GB").format(builtIn)}. Add your own for anything else you want to track or filter by.</p>
      {own.length > 0 && <ul className="panel divide-y divide-line">{own.map((c) => <CategoryRow key={c.id} {...c} />)}</ul>}
      <form className="flex max-w-md flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); if (await save(() => saveCategory(null, name))) setName(""); }}>
        <div className="min-w-40 flex-1"><Field label="New category" autoComplete="off" value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} /></div>
        <Submit className="btn" pending={pending} busy="Adding">Add category</Submit>
      </form>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}

function CategoryRow({ id, name }: { id: string; name: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const { pending, problem, save } = useSave();
  return (
    <li className="px-4 py-2">
      {draft === null ? (
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 font-semibold break-words">{name}</span>
          <button className="btn" onClick={() => setDraft(name)} aria-label={`Rename ${name}`}>Rename</button>
          <button className="btn btn-danger" disabled={pending} onClick={() => save(() => deleteCategory(id))} aria-label={`Delete ${name}`}>Delete</button>
        </div>
      ) : (
        <form className="flex flex-wrap items-center gap-3" onSubmit={async (e) => { e.preventDefault(); if (await save(() => saveCategory(id, draft))) setDraft(null); }}>
          <input className="input min-w-40 flex-1 basis-40" required aria-label="Category name" value={draft} maxLength={40} autoFocus onChange={(e) => setDraft(e.target.value)} />
          <Submit className="btn" pending={pending} busy="Saving">Save</Submit>
          <button type="button" className="btn" onClick={() => setDraft(null)}>Cancel</button>
        </form>
      )}
      <ErrorNote>{problem?.error}</ErrorNote>
    </li>
  );
}
