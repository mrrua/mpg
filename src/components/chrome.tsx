"use client";
import Link, { useLinkStatus } from "next/link";

/** The small sign that stands for mpg wherever there's no room for the big one. */
export function Brand({ href, className = "" }: { href?: string; className?: string }) {
  const look = `inline-block rounded-md bg-sign px-3 pt-1.5 pb-0.5 text-lg leading-tight font-extrabold text-white ${className}`;
  return href ? <Link href={href} className={look}>mpg</Link> : <span className={look}>mpg</span>;
}

/** Tints the link it sits in while the next page is on its way. The link needs `relative`. */
export function LinkHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`link-hint ${pending ? "is-pending" : ""}`} />;
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="back">
      <svg viewBox="0 0 12 12" className="size-3 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 1.5 3.5 6 8 10.5" /></svg>
      <span className="min-w-0 truncate pt-0.5">{children}</span>
    </Link>
  );
}

export function Missing() {
  return (
    <>
      <h1>That page isn’t here</h1>
      <p className="mt-2 mb-6">It may have been deleted, or it belongs to another account.</p>
      <Link className="btn btn-main" href="/garage">Go to your garage</Link>
    </>
  );
}

export function Failed({ retry }: { retry: () => void }) {
  return (
    <>
      <h1>This page didn’t load</h1>
      <p className="mt-2 mb-6">Your records are safe. Check your connection and try again.</p>
      <button className="btn btn-main" onClick={() => retry()}>Try again</button>
    </>
  );
}
