"use client";
import Link from "next/link";
import Papa from "papaparse";
import { useId, useMemo, useState } from "react";
import { importCsv } from "@/lib/actions";
import { duplicateKey, exampleKeys, FIELDS, guessDateFormat, guessDecimal, isLogged, parseRow, readLayout, toVisits, unguard, type CategoryRef, type DateFormat, type ParseOptions, type RawRow } from "@/lib/csv";
import { checkImport, type Entry } from "@/lib/import-check";
import type { FuelSegment, Reading } from "@/lib/metrics";
import { distanceWord, formatDate, formatDistance, formatMoney, formatVolume, volumeShort, type Prefs } from "@/lib/units";
import { Check, ErrorNote, Select, Submit, useSave } from "./ui";

type File_ = {
  name: string; rows: RawRow[];
  /** The vehicles in a file that has several, and the one being imported. Null until one is picked. */
  vehicles: string[]; vehicle: string | null;
  /** Where each row sits in the spreadsheet, counting the heading as row 1. */
  lines: number[];
  options: ParseOptions; ignored: string[]; examples: number; askDates: boolean;
};
const vehicleOf = (r: RawRow) => unguard(r.vehicle ?? "").trim();
const PREVIEW = 50;
/** Longer lists of warnings are cut, with a count of the rest. */
const LISTED = 5;

type Props = {
  vehicleId: string; name: string; prefs: Prefs; categories: CategoryRef[]; existing: string[];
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

export function ImportWizard({ vehicleId, name, prefs, categories, existing, start, logged }: Props) {
  const inputId = useId();
  const [file, setFile] = useState<File_ | null>(null);
  const [fileError, setFileError] = useState("");
  const [skipErrors, setSkipErrors] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [done, setDone] = useState<{ count: number; gaps: FuelSegment[] } | null>(null);
  const { pending, problem, save } = useSave();

  async function open(f: File | undefined) {
    if (!f) return;
    setFileError("");
    setFile(null);
    setDone(null);
    if (/\.(xlsx?|numbers|ods)$/i.test(f.name)) return setFileError("That’s a spreadsheet file. Open it, save or export it as CSV, then choose the CSV.");
    if (f.size > 3_000_000) return setFileError("That file is over 3 MB. Split it into smaller files.");
    const text = await f.text().catch(() => null);
    if (text === null) return setFileError("That file couldn’t be read. Export it as CSV again and retry.");
    // Rows added in a text editor can end differently from the example's own, which would run them together.
    Papa.parse<Record<string, string>>(text.replace(/\r\n?/g, "\n"), {
      header: true,
      complete: ({ data: every, meta }) => {
        const filled = every.map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => Object.values(r).flat().some((v) => v.trim()));
        const data = filled.map(({ r }) => r);
        const headers = (meta.fields ?? []).filter((h) => h.trim());
        if (!headers.length || !data.length) return setFileError("No rows found. The first line should be column names, with records below it.");
        const layout = readLayout(headers, prefs);
        if (!layout.ok) return setFileError(layout.error);
        const { columns, ignored, distanceUnit, volumeUnit } = layout;
        const all: RawRow[] = data.map((r) => Object.fromEntries(FIELDS.flatMap((f) => (columns[f.key] ? [[f.key, r[columns[f.key]!] ?? ""]] : []))));
        const decimal = guessDecimal(all.flatMap((r) => [r.odometer ?? "", r.volume ?? "", r.cost ?? ""]), meta.delimiter);
        if (!decimal) return setFileError("This file uses both 1.5 and 1,5 for decimals. Pick one and choose the file again.");
        const dates = guessDateFormat(all.map((r) => r.date ?? "").filter((d) => d.trim()));
        const options = { distanceUnit, volumeUnit, decimal, dateFormat: dates ?? (prefs.currency === "USD" ? "mdy" : "dmy") };
        const examples = exampleKeys(layout, categories);
        const own = all.map((r, i) => ({ r, line: filled[i].line })).filter(({ r }) => {
          const p = parseRow(r, options, categories);
          return !p.ok || !examples.has(duplicateKey(p.row));
        });
        const rows = own.map(({ r }) => r);
        if (!rows.length) return setFileError("This file only has the example entries. Add your own under the headings and choose it again.");
        setSkipErrors(false);
        const vehicles = [...new Set(rows.map(vehicleOf))];
        const same = vehicles.find((c) => c.toLowerCase() === name.trim().toLowerCase());
        setFile({ name: f.name, rows, vehicles, vehicle: vehicles.length > 1 ? (same ?? null) : vehicles[0], lines: own.map(({ line }) => line), options, ignored, examples: all.length - rows.length, askDates: !dates });
      },
    });
  }

  const { results, visits } = useMemo(() => {
    const known = new Set(existing);
    const read = (file?.rows ?? []).flatMap((r, i) => (vehicleOf(r) === file!.vehicle ? [{ i, p: parseRow(r, file!.options, categories) }] : []));
    const visits = toVisits(read.flatMap(({ i, p }) => (p.ok ? [{ ...p.row, i }] : []))).map((v) => ({ ...v, duplicate: isLogged(v, known) }));
    const twice = new Set(visits.flatMap((v) => (v.duplicate ? v.rows.map((r) => r.i) : [])));
    return { results: read.map(({ i, p }) => ({ i, p, duplicate: twice.has(i) })), visits };
  }, [file, categories, existing]);

  const errors = results.filter((r) => !r.p.ok).length;
  const duplicates = visits.filter((v) => v.duplicate).length;
  const ready = visits.length - (skipDuplicates ? duplicates : 0);
  const names = new Map(categories.map((c) => [c.id, c.name]));

  const { odd, gaps } = useMemo(() => checkImport(start, logged, results.flatMap(({ i, p, duplicate }): Entry[] => {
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
  const order = [...results].sort((a, b) => Number(a.p.ok) - Number(b.p.ok) || Number(oddRow.has(`row-${b.i}`)) - Number(oddRow.has(`row-${a.i}`)) || Number(b.duplicate) - Number(a.duplicate) || a.i - b.i);

  return (
    <div className="mt-4 space-y-4 sm:mt-5">
      <section className="panel p-5 sm:p-7">
        <h2>Start with the example file</h2>
        <p className="mt-1 max-w-prose">It has the headings mpg expects and a few sample entries. Open it in Excel, Numbers or Google Sheets, put your own records under the headings, then save it as CSV.</p>
        <a className="btn mt-4 max-sm:w-full" href="/api/import-example" download>Download example file</a>
        <details className="mt-4">
          <summary className="link link-tap">What goes in each column</summary>
          <dl className="mt-3 grid max-w-prose gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr] [&_dt]:font-bold max-sm:[&_dd]:-mt-3">
            <dt>Date</dt><dd>Like 2025-03-02 or 3/2/2025.</dd>
            <dt>Odometer</dt><dd>Needed for fill-ups. Can be blank for anything else.</dd>
            <dt>Category</dt><dd>One of yours: {categories.map((c) => c.name).join(", ")}.</dd>
            <dt>Description</dt><dd>What was done or paid for. Optional.</dd>
            <dt>Fuel amount</dt><dd>Only for fill-ups.</dd>
            <dt>Total cost</dt><dd>What you paid in all, not the price per {volumeShort(prefs.volumeUnit) === "L" ? "liter" : "gallon"}. Put a minus in front of money back, such as a refund.</dd>
            <dt>Full tank</dt><dd>Yes or no. Blank counts as yes.</dd>
            <dt>Extra columns</dt><dd>You can add Vendor, Notes, and Missed fill-up (yes or no). Rows with the same date and Entry number become one entry. A file exported from mpg works too.</dd>
          </dl>
        </details>
      </section>

      <section className="panel p-5 sm:p-7">
        <h2 className="mb-4">Choose your file</h2>
        <label className="label" htmlFor={inputId}>CSV file</label>
        {/* Cleared on click so a corrected file with the same name is read again. */}
        <input id={inputId} className="input" type="file" accept=".csv,text/csv,text/plain" onClick={(e) => { e.currentTarget.value = ""; }} onChange={(e) => open(e.target.files?.[0])} />
        <ErrorNote>{fileError}</ErrorNote>
      </section>

      {file && (
        <>
          <section className="panel p-5 sm:p-7">
            <h2>Check before importing</h2>
            <p className="mb-3" role="status">
              {results.length} {results.length === 1 ? "row" : "rows"}{visits.length + errors < results.length && `, ${visits.length} entries`}: <strong>{ready} ready</strong>, {errors} with problems, {duplicates} already logged.
            </p>
            {file.vehicles.length > 1 && (
              <div className="mb-4 max-w-xs">
                <Select label={`This file has ${file.vehicles.length} vehicles. Import`} value={file.vehicle ?? "?"} onChange={(e) => setFile({ ...file, vehicle: e.target.value })}>
                  {file.vehicle === null && <option value="?" disabled>Choose one</option>}
                  {file.vehicles.map((c) => <option key={c} value={c}>{c || "Rows with no vehicle"}</option>)}
                </Select>
                <p className="mt-1 text-sm text-muted">It goes into {name}.</p>
              </div>
            )}
            {file.examples > 0 && <p className="mb-3 text-muted">{file.examples === 1 ? "1 example entry was" : `${file.examples} example entries were`} left out.</p>}
            {file.ignored.length > 0 && <p className="mb-3 break-words text-muted">Columns mpg doesn’t use: {file.ignored.join(", ")}.</p>}
            {file.askDates && (
              <div className="mb-4 max-w-xs">
                <Select label="Dates in this file are" value={file.options.dateFormat} onChange={(e) => setFile({ ...file, options: { ...file.options, dateFormat: e.target.value as DateFormat } })}>
                  <option value="mdy">Month/day/year</option><option value="dmy">Day/month/year</option>
                </Select>
              </div>
            )}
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
                  ) : <p className="note-error">Row {file.lines[i]}: {p.error}</p>}
                </li>
              ))}
            </ul>
            <div className="overflow-x-auto max-sm:hidden">
              <table className="table table-flush">
                <thead><tr><th className="r">Row</th><th>Date</th><th>Entry</th><th className="r">Odometer</th><th className="r">Fuel</th><th className="r">Cost</th></tr></thead>
                <tbody>
                  {order.slice(0, PREVIEW).map(({ p, duplicate, i }) => (
                    <tr key={i} className={duplicate && skipDuplicates ? "text-muted" : ""}>
                      <td className="r">{file.lines[i]}</td>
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
                const r = await save(() => importCsv(vehicleId, { fileName: file.name.slice(0, 200), options: file.options, rows: file.rows.filter((r) => vehicleOf(r) === file.vehicle), skipErrors, skipDuplicates }));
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
