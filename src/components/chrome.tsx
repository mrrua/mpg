"use client";
import Link, { useLinkStatus } from "next/link";
import { Car } from "./car";
import { Icon } from "./icons";

export function Brand({ href, className = "" }: { href?: string; className?: string }) {
  const look = `inline-block text-2xl leading-none figure ${className}`;
  return href ? <Link href={href} className={look}>mpg</Link> : <span className={look}>mpg</span>;
}

/** Tints the link it sits in while the next page is on its way. The link needs `relative`. */
export function LinkHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`link-hint ${pending ? "is-pending" : ""}`} />;
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="back"><Icon name="back" className="-ml-1 size-5" /><span className="min-w-0 truncate">{children}</span></Link>;
}

/** Something went wrong, said on the same painted card the empty screens use. */
function Stop({ title, body, paint, text, children }: { title: string; body: string; paint: string; text: string; children: React.ReactNode }) {
  return (
    <section data-paint={paint} className="painted overflow-hidden rounded-[28px] px-6 pt-8 sm:grid sm:grid-cols-2 sm:items-end sm:gap-8 sm:px-10 sm:pt-14">
      <div className="pb-8 sm:pb-14">
        <h1 className="text-4xl sm:text-5xl">{title}</h1>
        <p className="mt-4 mb-7 max-w-md text-lg">{text}</p>
        {children}
      </div>
      <Car body={body} paint={paint} road className="mx-auto w-full max-w-md pb-6" />
    </section>
  );
}

export function Missing() {
  return (
    <Stop title="That page isn’t here" body="coupe" paint="violet" text="It may have been deleted, or it belongs to another account.">
      <Link className="btn btn-paint text-lg" href="/garage">Go to your garage</Link>
    </Stop>
  );
}

export function Failed({ retry }: { retry: () => void }) {
  return (
    <Stop title="This page didn’t load" body="van" paint="orange" text="Your records are safe. Check your connection and try again.">
      <button className="btn btn-paint text-lg" onClick={() => retry()}>Try again</button>
    </Stop>
  );
}
