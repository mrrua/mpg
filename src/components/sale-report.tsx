"use client";
import Link from "next/link";
import { useState } from "react";
import { Car } from "./car";
import { BackLink } from "./chrome";
import { Check } from "./ui";

type Props = {
  id: string; name: string; car: string; plate: string | null; body: string; paint: string;
  odometer: { now: string; on: string }; since: { date: string; odometer: string };
  economy: string | null; tanks: number;
  work: { id: string; date: string; odometer: string | null; shop: string | null; done: string[]; cost: string }[];
};

/** One car's service history, laid out for a buyer. The choices beside it aren't printed. */
export function SaleReport({ id, name, car, plate, body, paint, odometer, since, economy, tanks, work }: Props) {
  const [show, setShow] = useState({ costs: false, plate: false, economy: true });
  const [about, setAbout] = useState("");
  const toggle = (k: keyof typeof show) => ({ checked: show[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setShow({ ...show, [k]: e.target.checked }) });
  const facts = [
    ["Odometer", odometer.now, `on ${odometer.on}`],
    ["Records start", since.date, `at ${since.odometer}`],
    ...(show.economy && economy ? [["Average fuel economy", economy, `over ${tanks} full ${tanks === 1 ? "tank" : "tanks"}`]] : []),
    ...(show.plate && plate ? [["Plate", plate, ""]] : []),
  ];
  return (
    <>
      <div className="no-print">
        <BackLink href={`/vehicles/${id}`}>{name}</BackLink>
        <h1 className="mt-1 mb-5">Sale report</h1>
      </div>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] lg:items-start print:block">
        <section className="panel no-print space-y-4 p-5 sm:p-7">
          <p>Print it, or save it as a PDF to send to a buyer. Your notes, fill-ups and other bills stay out of it.</p>
          <div>
            <Check label="Show what the work cost" {...toggle("costs")} />
            {economy && <Check label="Show fuel economy" {...toggle("economy")} />}
            {plate && <Check label="Show the plate" {...toggle("plate")} />}
          </div>
          <div>
            <label className="label" htmlFor="about">About the car <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="about" className="input" rows={4} maxLength={1000} value={about} onChange={(e) => setAbout(e.target.value)} aria-describedby="about-hint" />
            <p id="about-hint" className="mt-1 text-sm text-muted">Goes on the report. It isn’t saved.</p>
          </div>
          <button type="button" className="btn btn-main w-full" onClick={() => window.print()}>Print or save as PDF</button>
        </section>

        <article className="panel print-plain p-5 sm:p-9" aria-label="Report">
          <header className="flex items-end justify-between gap-5 border-b-2 border-ink pb-5">
            <div className="min-w-0">
              <h2 className="text-2xl font-extrabold break-words sm:text-3xl print:text-3xl">{car || name}</h2>
              <p className="mt-1.5 text-lg">Service history</p>
            </div>
            <span data-paint={paint} className="block w-24 flex-none min-[360px]:w-32 sm:w-48 print:w-40"><Car body={body} paint={paint} className="w-full" /></span>
          </header>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-line py-5 sm:flex sm:flex-wrap sm:gap-x-12">
            {facts.map(([k, x, note]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-bold">{x}</dd><dd className="text-sm text-muted">{note}</dd></div>)}
          </dl>
          {about.trim() && <div className="border-b border-line py-5"><p className="max-w-prose break-words whitespace-pre-wrap">{about.trim()}</p></div>}
          {work.length ? (
            <>
              <ul className="divide-y divide-line sm:hidden print:hidden">
                {work.map((w) => (
                  <li key={w.id} className="py-4">
                    <p className="font-bold break-words">{w.done.join(", ")}</p>
                    <p className="text-sm text-muted">{[w.date, w.odometer, w.shop, show.costs && w.cost].filter(Boolean).join(", ")}</p>
                  </li>
                ))}
              </ul>
              <table className="table table-flush mt-3 max-sm:hidden print:table!">
                <thead><tr><th>Date</th><th className="r">Odometer</th><th>Work done</th><th>Shop</th>{show.costs && <th className="r">Cost</th>}</tr></thead>
                <tbody>
                  {work.map((w) => (
                    <tr key={w.id}>
                      <td className="whitespace-nowrap">{w.date}</td><td className="r">{w.odometer ?? "–"}</td>
                      <td className="font-semibold break-words">{w.done.map((d, i) => <span key={i} className="block">{d}</span>)}</td><td className="break-words">{w.shop ?? "–"}</td>
                      {show.costs && <td className="r">{w.cost}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : <p className="py-6">No service logged yet. <Link className="link no-print" href={`/vehicles/${id}/events/new?type=service`}>Add some</Link></p>}
          <p className="mt-6 text-sm text-muted">Kept in mpg by the owner. Shows {work.length} {work.length === 1 ? "record" : "records"} of maintenance, repairs and tires, as they were entered.</p>
        </article>
      </div>
    </>
  );
}
