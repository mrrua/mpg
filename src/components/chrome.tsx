"use client";
import Link, { useLinkStatus } from "next/link";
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

export function Missing() {
  return (
    <>
      <h1>That page isn’t here</h1>
      <p className="mt-3 mb-6">It may have been deleted, or it belongs to another account.</p>
      <Link className="btn btn-main" href="/garage">Go to your garage</Link>
    </>
  );
}

export function Failed({ retry }: { retry: () => void }) {
  return (
    <>
      <h1>This page didn’t load</h1>
      <p className="mt-3 mb-6">Your records are safe. Check your connection and try again.</p>
      <button className="btn btn-main" onClick={() => retry()}>Try again</button>
    </>
  );
}
