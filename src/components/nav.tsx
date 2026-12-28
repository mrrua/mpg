"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand, LinkHint } from "./chrome";
import { Icon, type IconName } from "./icons";

const TABS: { href: string; label: string; also?: string; icon: IconName }[] = [
  { href: "/garage", label: "Garage", also: "/vehicles", icon: "garage" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

/** A bar across the top on a computer; within reach of a thumb on a phone. Logging is one tap from
 * anywhere, and on a phone the bar then makes way for the save button. */
export function Nav() {
  const path = usePathname();
  const here = path.match(/^\/vehicles\/(?!new$)([^/]+)/)?.[1];
  const logging = /\/events\//.test(path);
  return (
    <div className={`fixed inset-x-0 bottom-0 z-20 flex items-center gap-2.5 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:pointer-events-none sm:static sm:mx-auto sm:max-w-6xl sm:gap-6 sm:px-6 sm:py-4 ${logging ? "max-sm:hidden" : ""}`}>
      <Brand href="/garage" className="max-sm:hidden" />
      <nav aria-label="Main" className="pointer-events-auto flex flex-1 gap-1 rounded-[22px] bg-surface p-1.5 max-sm:shadow-[0_6px_24px_rgb(0_0_0/0.22)] sm:flex-none sm:rounded-2xl sm:p-1">
        {TABS.map((t) => {
          const on = path.startsWith(t.href) || (t.also && path.startsWith(t.also));
          return (
            <Link
              key={t.href} href={t.href} aria-current={on ? "page" : undefined}
              className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold sm:min-h-10 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-xl sm:px-4 sm:text-[0.9375rem] ${on ? "bg-ink text-on-ink" : "text-muted hover:text-ink"}`}
            >
              <Icon name={t.icon} />
              {t.label}
              <LinkHint />
            </Link>
          );
        })}
      </nav>
      {!logging && (
        <Link href={here ? `/vehicles/${here}/events/new` : "/log"} className="btn btn-main pointer-events-auto max-sm:size-[3.75rem] max-sm:rounded-[22px] max-sm:p-0 max-sm:shadow-[0_6px_24px_rgb(0_0_0/0.3)] sm:ml-auto">
          <Icon name="plus" className="size-7 sm:size-5" /><span className="max-sm:sr-only">Log an entry</span>
          <LinkHint />
        </Link>
      )}
    </div>
  );
}
