import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TrendChart } from "@/components/charts";
import { CostDemo } from "@/components/cost-demo";
import { currentUser } from "@/lib/auth";

const title = "mpg | Know what each mile costs";
const description = "Log fill-ups, service and other car costs, and see the real cost per mile of every car you own.";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000"),
    title: { absolute: title },
    description,
    openGraph: { title, description, url: "/", siteName: "mpg", images: [{ url: "/og.png", width: 1200, height: 630, alt: "mpg. Know what each mile costs." }] },
    twitter: { card: "summary_large_image" },
  };
}

const HISTORY = [
  { date: "Jun 14", title: "Fill-up", detail: "61,240 mi, 11.8 gal, 31.2 MPG", cost: "$38.94" },
  { date: "Jun 2", title: "Oil change, Front brake pads", detail: "60,905 mi, Main Street Garage", cost: "$284.50" },
  { date: "May 30", title: "Fill-up", detail: "60,872 mi, 12.1 gal, 30.4 MPG", cost: "$40.54" },
];

// Example figures, one point a month.
const month = (i: number) => Date.UTC(2026, i, 1);
const WAGON = [0.41, 0.36, 0.33, 0.31, 0.34, 0.32, 0.31, 0.3, 0.29, 0.3, 0.29, 0.286];
const TRUCK = [0.52, 0.49, 0.46, 0.51, 0.49, 0.47, 0.46, 0.48, 0.47, 0.46, 0.45, 0.447];
const TREND = WAGON.map((w, i) => ({ x: month(i), wagon: w, truck: TRUCK[i] }));

export default async function Home() {
  if (await currentUser()) redirect("/garage");
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <span className="rounded-md bg-sign px-3 pt-1.5 pb-0.5 text-xl leading-tight font-extrabold text-white">mpg</span>
        <Link className="btn" href="/login">Log in</Link>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pt-8 pb-16 md:grid-cols-2 md:items-center md:gap-16 md:pt-16 md:pb-24">
          <div>
            <h1 className="text-5xl leading-[1.02] sm:text-6xl">Know what each mile costs</h1>
            <p className="mt-5 max-w-[34rem] text-xl">Log your fill-ups, service and other car costs. mpg turns them into fuel economy and a real cost per mile for every car you own.</p>
            <div className="mt-8"><Link className="btn btn-main px-6 text-lg" href="/signup">Create an account</Link></div>
          </div>
          <CostDemo />
        </section>

        <div className="border-y border-line bg-surface">
          <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-[2fr_3fr] md:items-center md:gap-16">
            <div>
              <h2 className="text-3xl leading-tight font-extrabold">Your car’s whole history in one place</h2>
              <p className="mt-4 text-lg">At the pump, enter the odometer and any two of gallons, price and total. mpg works out the third, then your fuel economy between full tanks.</p>
              <p className="mt-4 text-lg">For service, record what was done, where, and what each job cost.</p>
            </div>
            <figure>
              <ul className="divide-y divide-line rounded-[10px] border border-line bg-page">
                {HISTORY.map((e) => (
                  <li key={e.date} className="grid grid-cols-[1fr_auto] gap-x-4 px-5 py-4 sm:grid-cols-[4.5rem_1fr_auto]">
                    <span className="text-muted max-sm:order-3">{e.date}</span>
                    <span><span className="block font-bold">{e.title}</span><span className="num block text-muted">{e.detail}</span></span>
                    <span className="num font-bold">{e.cost}</span>
                  </li>
                ))}
              </ul>
              <figcaption className="mt-2 text-sm text-muted">Example entries</figcaption>
            </figure>
          </section>
        </div>

        <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-[3fr_2fr] md:items-center md:gap-16">
          <figure className="panel min-w-0 p-5 max-md:order-2">
            <figcaption className="mb-3 font-bold">Running cost per mile <span className="font-normal text-muted">(example)</span></figcaption>
            <TrendChart rows={TREND} x="month" kind="unitPrice" currency="USD" series={[{ key: "wagon", name: "Family wagon", slot: 1 }, { key: "truck", name: "Work truck", slot: 2 }]} />
          </figure>
          <div>
            <h2 className="text-3xl leading-tight font-extrabold">See which car costs more, and why</h2>
            <p className="mt-4 text-lg">Compare the cars in your garage over any dates. Count only fuel, everything but insurance, or whatever mix answers your question.</p>
          </div>
        </section>

        <div className="border-t border-line bg-surface">
          <section className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="max-w-xl text-3xl leading-tight font-extrabold">Already keep a spreadsheet? Import it</h2>
            <p className="mt-4 max-w-[38rem] text-lg">Import a CSV by matching your columns, check the rows before they’re saved, and undo it if something’s off. You can export your history to CSV any time.</p>
            <p className="mt-4 max-w-[38rem] text-lg">mpg runs in any browser, and you can add it to your phone’s home screen. Use miles or kilometers, gallons or liters.</p>
            <div className="mt-8"><Link className="btn btn-main px-6 text-lg" href="/signup">Create an account</Link></div>
          </section>
        </div>
      </main>
    </>
  );
}
