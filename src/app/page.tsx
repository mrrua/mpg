import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TrendChart } from "@/components/charts";
import { Car } from "@/components/car";
import { Hero } from "@/components/cost-demo";
import { Version } from "@/components/version";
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

// Example figures, one point a month.
const month = (i: number) => Date.UTC(2026, i, 1);
const WAGON = [0.41, 0.36, 0.33, 0.31, 0.34, 0.32, 0.31, 0.3, 0.29, 0.3, 0.29, 0.286];
const TRUCK = [0.52, 0.49, 0.46, 0.51, 0.49, 0.47, 0.46, 0.48, 0.47, 0.46, 0.45, 0.447];
const TREND = WAGON.map((w, i) => ({ x: month(i), wagon: w, truck: TRUCK[i] }));

export default async function Home() {
  if (await currentUser()) redirect("/garage");
  return (
    <main>
      <Hero />

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-2 md:items-center md:gap-16 md:py-28">
        <div>
          <h2 className="text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl">Log a <span className="whitespace-nowrap">fill-up</span> right at the pump</h2>
          <p className="mt-5 text-lg">Enter the odometer and any two of gallons, price and total. mpg works out the third, and shows how the tank did before you save it.</p>
          <p className="mt-4 text-lg">For service, record what was done, where, and what each job cost.</p>
        </div>
        <figure>
          <div className="overflow-hidden rounded-[28px] bg-surface">
            <div data-paint="red" className="painted flex items-end justify-between gap-4 px-5 pt-5 pb-4">
              <p className="text-2xl font-extrabold tracking-tight">Work truck</p><Car body="pickup" paint="red" road className="w-40" />
            </div>
            <dl className="grid grid-cols-2 gap-3 p-5">
              {[["Odometer", "100,586"], ["Gallons", "21.4"], ["Price", "$3.10"], ["Total", "$66.34"]].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-sunken px-4 py-3"><dt className="text-sm text-muted">{k}</dt><dd className="num text-2xl font-bold">{v}</dd></div>
              ))}
            </dl>
            <dl className="inked m-5 mt-0 flex flex-wrap items-end justify-between gap-5 rounded-[20px] p-5">
              <div><dd className="figure text-6xl">16.6</dd><dt className="mt-2 text-muted">MPG this tank</dt></div>
              <div><dd className="figure text-3xl">18.7¢</dd><dt className="mt-2 text-muted">fuel per mile</dt></div>
            </dl>
          </div>
          <figcaption className="mt-3 text-sm text-muted">Example fill-up, 355 miles after the last one</figcaption>
        </figure>
      </section>

      <div className="bg-surface">
        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-[3fr_2fr] md:items-center md:gap-16 md:py-28">
          <figure className="min-w-0 max-md:order-2">
            <figcaption className="mb-4 text-lg font-bold">Running cost per mile <span className="font-normal text-muted">(example)</span></figcaption>
            <TrendChart rows={TREND} x="month" kind="unitPrice" currency="USD" series={[{ key: "wagon", name: "Family wagon", slot: 4 }, { key: "truck", name: "Work truck", slot: 8 }]} />
          </figure>
          <div>
            <h2 className="text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl">See which car costs more, and why</h2>
            <p className="mt-5 text-lg">Compare the cars in your garage over any dates. Count only fuel, everything but insurance, or whatever mix answers your question.</p>
          </div>
        </section>
      </div>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <h2 className="max-w-3xl text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl">Put your records to work</h2>
        <div className="mt-6 grid gap-x-16 gap-y-4 text-lg md:grid-cols-2">
          <p>Already keep a spreadsheet? Copy it into our example file, check the rows before they’re saved, and undo it if something’s off. You can export your history to CSV any time.</p>
          <p>Set reminders for an oil change or registration, and mpg works out when each is due from how much you drive. Planning a drive? See what it costs in each of your cars.</p>
          <p>Share a car so everyone who drives it can log to it. When it’s time to sell, print its service history for the buyer, or compare keeping it with buying another.</p>
          <p>mpg runs in any browser, and you can add it to your phone’s home screen. Use miles or kilometers, gallons or liters.</p>
        </div>
      </section>

      <section data-paint="blue" className="painted overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-end gap-8 px-4 pt-16 pb-10 sm:px-6 md:grid-cols-2">
          <div className="md:pb-8">
            <h2 className="text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl">Put your car in the garage</h2>
            <Link className="btn btn-paint mt-7 min-h-14 px-7 text-lg" href="/signup">Create an account</Link>
          </div>
          <Car body="hatchback" paint="blue" road className="w-full" />
        </div>
        <Version className="mx-auto max-w-6xl px-4 pb-8 sm:px-6" />
      </section>
    </main>
  );
}
