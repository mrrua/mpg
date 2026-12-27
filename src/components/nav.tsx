"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/garage", label: "Garage", also: "/vehicles", icon: "M3 20V9l9-5 9 5v11M7 20v-7h10v7M7 16.5h10" },
  { href: "/reports", label: "Reports", icon: "M4 4v16h16M8 15l4-5 3 3 5-7" },
  { href: "/settings", label: "Settings", icon: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:static sm:border-t-0 sm:border-b sm:pb-0"
    >
      <div className="mx-auto flex max-w-5xl sm:items-center sm:gap-2 sm:px-4">
        <Link href="/garage" className="mr-4 hidden rounded-md bg-sign px-3 pt-1.5 pb-0.5 text-lg leading-tight font-extrabold text-white sm:block">mpg</Link>
        {TABS.map((t) => {
          const on = path.startsWith(t.href) || (t.also && path.startsWith(t.also));
          return (
            <Link
              key={t.href} href={t.href} aria-current={on ? "page" : undefined}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-sm font-semibold sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-base ${on ? "text-accent" : "text-muted hover:text-ink"}`}
            >
              <svg viewBox="0 0 24 24" className="size-6 sm:size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
