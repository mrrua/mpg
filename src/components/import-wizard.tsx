"use client";
import Link from "next/link";
import Papa from "papaparse";
import { useId, useMemo, useState } from "react";
import { importCsv } from "@/lib/actions";
import { duplicateKey, FIELDS, guessColumns, guessDateFormat, parseRow, type CategoryRef, type FieldKey, type ParseOptions, type RawRow } from "@/lib/csv";
import { checkImport, type Entry } from "@/lib/import-check";
import type { FuelSegment, Reading } from "@/lib/metrics";
import { DISTANCE_LABEL, distanceWord, formatDate, formatDistance, formatMoney, formatVolume, VOLUME_LABEL, type Prefs } from "@/lib/units";
import { Check, ErrorNote, Select, Submit, useSave } from "./ui";

type File_ = { name: string; headers: string[]; rows: Record<string, string>[] };
const PREVIEW = 50;
/** Longer lists of warnings are cut, with a count of the rest. */
const LISTED = 5;

type Props = {
  vehicleId: string; prefs: Prefs; categories: CategoryRef[]; existing: string[];
  /** What the rows are checked against: the starting odometer and everything logged so far. */
  start: Reading; logged: Entry[];
};

function Gaps({ gaps, prefs, children, link }: { gaps: FuelSegment[]; prefs: Prefs; children: React.ReactNode; link?: (g: FuelSegment) => string | undefined }) {
  return (
    <div className="note-warn mb-4 space-y-2">
      <p><strong>{gaps.length === 1 ? "A fill-up looks" : "Fill-ups look"} to be missing.</strong> {gaps.length === 1 ? "This tank went" : "These tanks went"} too far on the fuel logged, so the MPG would be too high:</p>
      <ul className="list-disc space-y-3 pl-5">
        {gaps.slice(0, LISTED).map((g) => {
          const href = link?.(g);
          const text = `${formatDistance(g.distance, prefs)} on ${formatVolume(g.volume, prefs)}, filled ${formatDate(g.date)}`;
          return <li key={g.eventId}>{href ? <Link className="link" href={href}>{text}</Link> : text}</li>;
        })}
        {gaps.length > LISTED && <li>and {gaps.length - LISTED} more</li>}
      </ul>
      <p>{children}</p>
    </div>
  );
}

export function ImportWizard({ vehicleId, prefs, categories, existing, start, logged }: Props) {
  const inputId = useId();
  const [file, setFile] = useState<File_ | null>(null);
  const [fileError, setFileError] = useState("");
  const [columns, setColumns] = useState<Partial<Record<FieldKey, string>>>({});
  const [options, setOptions] = useState<ParseOptions>({ dateFormat: "mdy", decimal: ".", distanceUnit: prefs.distanceUnit, volumeUnit: prefs.volumeUnit, fallbackCategory: "maintenance" });
  const [skipErrors, setSkipErrors] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [done, setDone] = useState<{ count: number; gaps: FuelSegment[] } | null>(null);
  const { pending, problem, save } = useSave();

  function open(f: File | undefined) {
    if (!f) return;
    setFileError("");
    setFile(null);
    setDone(null);
    if (/\.(xlsx?|numbers|ods)$/i.test(f.name)) return setFileError("That’s a spreadsheet file. Open it, save or export it as CSV, then choose the CSV.");
    if (f.size > 3_000_000) return setFileError("That file is over 3 MB. Split it into smaller files.");
    Papa.parse<Record<string, string>>(f, {
      header: true,
      skipEmptyLines: "greedy",
      complete: ({ data, meta }) => {
        const headers = (meta.fields ?? []).filter((h) => h.trim());
        if (!headers.length || !data.length) return setFileError("No rows found. The first line should be column names, with records below it.");
        const guess = guessColumns(headers);
        setColumns(guess);
        if (guess.date) setOptions((o) => ({ ...o, dateFormat: guessDateFormat(data.map((r) => r[guess.date!] ?? "").filter(Boolean)) }));
        setFile({ name: f.name, headers, rows: data });
      },
      error: () => setFileError("That file couldn’t be read. Export it as CSV again and retry."),
    });
  }

  const raw: RawRow[] = useMemo(
    () => (file?.rows ?? []).map((r) => Object.fromEntries(FIELDS.flatMap((f) => (columns[f.key] ? [[f.key, r[columns[f.key]!] ?? ""]] : [])))),
    [file, columns],
  );
  const results = useMemo(() => {
    const known = new Set(existing);
    return raw.map((r) => {
      const p = parseRow(r, options, categories);
      return { p, duplicate: p.ok && known.has(duplicateKey(p.row)) };
    });
  }, [raw, options, categories, existing]);

  const errors = results.filter((r) => !r.p.ok).length;
  const duplicates = results.filter((r) => r.duplicate).length;
  const ready = results.length - errors - (skipDuplicates ? duplicates : 0);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const pick = <K extends keyof ParseOptions>(k: K) => ({ value: options[k], onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setOptions({ ...options, [k]: e.target.value as ParseOptions[K] }) });

  const { odd, gaps } = useMemo(() => checkImport(start, logged, results.flatMap(({ p, duplicate }, i): Entry[] => {
    if (!p.ok || (duplicate && skipDuplicates)) return [];
    const { date, odometer, volume, fullTank, missedPrevious } = p.row;
    return [{ id: `row-${i}`, date, odometer, fuel: volume === null ? null : { volume, fullTank, missedPrevious } }];
  })), [start, logged, results, skipDuplicates]);
  const oddRow = new Map(odd.map((o) => [o.id, `Doesn’t fit ${formatDistance(o.near.odometer, prefs)} on ${formatDate(o.near.date)}`]));
  const oddLogged = odd.filter((o) => !o.id.startsWith("row-"));
  const oddRows = odd.length - oddLogged.length;

  if (done !== null) return (
    <div className="panel mt-4 space-y-4 p-5 sm:mt-5 sm:p-7" role="status">
      <h2>Imported {done.count} {done.count === 1 ? "entry" : "entries"}</h2>
      <p>If something looks wrong, you can undo the whole import from this page.</p>
      {done.gaps.length > 0 && (
        <Gaps gaps={done.gaps} prefs={prefs} link={(g) => {
          // The page refreshes after an import, so new entries can be opened too.
          const e = logged.find((e) => e.fuel && e.date === g.date && (e.id === g.eventId || g.eventId.startsWith("row-")) && Math.abs(e.odometer! - g.odometer) < 1);
          return e && `/vehicles/${vehicleId}/events/${e.id}`;
        }}>Open {done.gaps.length === 1 ? "it" : "each one"} and tick “I missed logging a fill-up before this one”.</Gaps>
      )}
      <div className="flex flex-wrap gap-3">
        <Link className="btn btn-main" href={`/vehicles/${vehicleId}`}>See the history</Link>
        <button className="btn" onClick={() => { setDone(null); setFile(null); }}>Import another file</button>
      </div>
    </div>
  );

  // Problems first, since those are the rows that need a decision.
  const order = results.map((r, i) => ({ ...r, i })).sort((a, b) => Number(a.p.ok) - Number(b.p.ok) || Number(oddRow.has(`row-${b.i}`)) - Number(oddRow.has(`row-${a.i}`)) || Number(b.duplicate) - Number(a.duplicate) || a.i - b.i);

  return (
    <div className="mt-4 space-y-4 sm:mt-5">
      <div className="panel p-5 sm:p-7">
        <label className="label" htmlFor={inputId}>CSV file</label>
        <input id={inputId} className="input" type="file" accept=".csv,text/csv,text/plain" onChange={(e) => open(e.target.files?.[0])} />
        <p className="mt-1 text-sm text-muted">From Excel, Numbers or Google Sheets, export or download as CSV first.</p>
        <ErrorNote>{fileError}</ErrorNote>
      </div>

      {file && (
        <>
          <section className="panel p-5 sm:p-7">
            <h2>Match your columns</h2>
            <p className="mb-4 text-muted">We guessed from the column names. Rows with a fuel amount become fill-ups. The rest become service or other costs.</p>
            <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 items-end lg:grid-cols-4">
              {FIELDS.map((f) => (
                <Select key={f.key} label={f.label} value={columns[f.key] ?? ""} onChange={(e) => setColumns({ ...columns, [f.key]: e.target.value || undefined })}>
                  <option value="">Not in my file</option>
                  {file.headers.map((h) => <option key={h}>{h}</option>)}
                </Select>
              ))}
            </div>
          </section>

          <section className="panel p-5 sm:p-7">
            <h2 className="mb-4">How the file is written</h2>
            <div className="grid grid-cols-1 gap-4 items-end sm:grid-cols-2 lg:grid-cols-3">
              <Select label="Dates" {...pick("dateFormat")}>
                <option value="mdy">Month/day/year</option><option value="dmy">Day/month/year</option><option value="ymd">Year-month-day</option>
              </Select>
              <Select label="Numbers" {...pick("decimal")}><option value=".">1,234.56</option><option value=",">1.234,56</option></Select>
              <Select label="Distance" {...pick("distanceUnit")}>{Object.entries(DISTANCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              <Select label="Fuel" {...pick("volumeUnit")}>{Object.entries(VOLUME_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              <Select label="If the category is unknown" {...pick("fallbackCategory")}>{categories.filter((c) => c.id !== "fuel").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </div>
          </section>

          <section className="panel p-5 sm:p-7">
            <h2>Check before importing</h2>
            <p className="mb-3" role="status">
              {results.length} rows: <strong>{ready} ready</strong>, {errors} with problems, {duplicates} already logged.
            </p>
            {odd.length > 0 && (
              <div className="note-warn mb-4 space-y-2">
                <p><strong>{odd.length === 1 ? "An odometer reading doesn’t" : `${odd.length} odometer readings don’t`} fit the others.</strong> One wrong reading can throw off your miles, cost per {distanceWord(prefs.distanceUnit)} and MPG.</p>
                {oddRows > 0 && <p>{oddRows === 1 ? "It’s" : `${oddRows} are`} marked in the list below. Correct {oddRows === 1 ? "it" : "them"} in your file and choose it again.</p>}
                {oddLogged.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5">
                    {oddLogged.slice(0, LISTED).map((o) => <li key={o.id}>{o.id === "start" ? "Your starting odometer" : "Already logged"}: {formatDistance(o.odometer, prefs)} on {formatDate(o.date)}. {`Your file has ${formatDistance(o.near.odometer, prefs)} on ${formatDate(o.near.date)}`}.</li>)}
                    {oddLogged.length > LISTED && <li>and {oddLogged.length - LISTED} more</li>}
                  </ul>
                )}
              </div>
            )}
            {gaps.length > 0 && <Gaps gaps={gaps} prefs={prefs}>Add the missing fill-ups to your file, or import anyway and mark the gap afterward. We’ll show you where.</Gaps>}
            {/* Six columns don't fit a phone, so each row gets two lines there. */}
            <ul className="divide-y divide-line sm:hidden">
              {order.slice(0, PREVIEW).map(({ p, duplicate, i }) => (
                <li key={i} className={`py-3 ${duplicate && skipDuplicates ? "text-muted" : ""}`}>
                  {p.ok ? (
                    <>
                      <p className="flex justify-between gap-3 font-bold"><span className="min-w-0 break-words">{names.get(p.row.categoryId)}{p.row.description && `: ${p.row.description}`}</span><span className="num">{formatMoney(p.row.cost, prefs)}</span></p>
                      <p className="num text-sm text-muted">{[formatDate(p.row.date), p.row.odometer !== null && formatDistance(p.row.odometer, prefs), p.row.volume !== null && formatVolume(p.row.volume, prefs), duplicate && "already logged"].filter(Boolean).join(", ")}</p>
                      {oddRow.has(`row-${i}`) && <p className="text-sm font-bold">{oddRow.get(`row-${i}`)}</p>}
                    </>
                  ) : <p className="note-error">Row {i + 2}: {p.error}</p>}
                </li>
              ))}
            </ul>
            <div className="overflow-x-auto max-sm:hidden">
              <table className="table table-flush">
                <thead><tr><th className="r">Row</th><th>Date</th><th>Entry</th><th className="r">Odometer</th><th className="r">Fuel</th><th className="r">Cost</th></tr></thead>
                <tbody>
                  {order.slice(0, PREVIEW).map(({ p, duplicate, i }) => (
                    <tr key={i} className={duplicate && skipDuplicates ? "text-muted" : ""}>
                      <td className="r">{i + 2}</td>
                      {p.ok ? (
                        <>
                          <td className="whitespace-nowrap">{formatDate(p.row.date)}</td>
                          <td>{names.get(p.row.categoryId)}{p.row.description && `: ${p.row.description}`}{duplicate && <strong> (already logged)</strong>}</td>
                          <td className="r">{p.row.odometer === null ? "–" : formatDistance(p.row.odometer, prefs)}{oddRow.has(`row-${i}`) && <span className="block text-sm font-bold">{oddRow.get(`row-${i}`)}</span>}</td>
                          <td className="r">{p.row.volume === null ? "–" : formatVolume(p.row.volume, prefs)}</td>
                          <td className="r">{formatMoney(p.row.cost, prefs)}</td>
                        </>
                      ) : <td colSpan={5} className="note-error">{p.error}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {results.length > PREVIEW && <p className="mt-2 text-sm text-muted">Showing {PREVIEW} of {results.length} rows, problems first.</p>}

            <div className="mt-4">
              {duplicates > 0 && <Check label={`Skip the ${duplicates} already logged`} checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} />}
              {errors > 0 && <Check label={`Leave out the ${errors} with problems`} checked={skipErrors} onChange={(e) => setSkipErrors(e.target.checked)} />}
            </div>
            <ErrorNote>{problem?.error}</ErrorNote>
            <Submit
              className="btn btn-main mt-3 min-h-14 px-7 text-lg max-sm:w-full" pending={pending} busy="Importing" disabled={!ready || (errors > 0 && !skipErrors)}
              onClick={async () => {
                const r = await save(() => importCsv(vehicleId, { fileName: file.name.slice(0, 200), options, rows: raw, skipErrors, skipDuplicates }));
                if (r) setDone({ count: r.count, gaps });
              }}
            >{`Import ${ready} ${ready === 1 ? "entry" : "entries"}`}</Submit>
            {errors > 0 && !skipErrors && <p className="mt-2 text-sm text-muted">Fix the problem rows in your file and choose it again, or leave them out.</p>}
          </section>
        </>
      )}
    </div>
  );
}
