"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand, LinkHint } from "./chrome";
import { Icon, type IconName } from "./icons";

const TABS: { href: string; label: string; also?: string[]; icon: IconName }[] = [
  { href: "/garage", label: "Garage", also: ["/vehicles", "/trip"], icon: "garage" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/settings", label: "Settings", also: ["/deleted"], icon: "settings" },
];

/** A bar across the top on a computer; within reach of a thumb on a phone. Logging is one tap from
 * anywhere, and on a phone the bar then makes way for the save button. */
export function Nav() {
  const path = usePathname();
  const here = path.match(/^\/vehicles\/(?!new$)([^/]+)/)?.[1];
  const logging = /\/events\//.test(path);
  // A phone shows only the form and its own save bar.
  const form = logging || /\/(new|edit)$/.test(path);
  return (
    <div className={`fixed inset-x-0 bottom-0 z-20 flex items-center gap-2.5 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:pointer-events-none sm:sticky sm:inset-x-auto sm:top-3 sm:bottom-auto sm:mx-auto sm:mt-3 sm:w-[calc(100%-3rem)] sm:max-w-[69rem] sm:gap-5 sm:p-0 ${form ? "max-sm:hidden" : ""}`}>
      {/* On a computer this is one bar. On a phone only the tabs sit on glass, with the button beside them. */}
      <span className="glass absolute inset-0 rounded-[22px] max-sm:hidden" aria-hidden />
      <Brand href="/garage" className="relative max-sm:hidden sm:pl-6" />
      <nav aria-label="Main" className="pointer-events-auto relative flex flex-1 gap-1 rounded-[24px] p-1.5 sm:flex-none">
        <span className="glass absolute inset-0 rounded-[inherit] sm:hidden" aria-hidden />
        {TABS.map((t) => {
          const on = path.startsWith(t.href) || t.also?.some((a) => path.startsWith(a));
          return (
            <Link
              key={t.href} href={t.href} aria-current={on ? "page" : undefined}
              className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold sm:min-h-10 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-xl sm:px-4 sm:text-[0.9375rem] ${on ? "bg-ink/12 text-ink" : "text-ink/80 hover:bg-ink/6 hover:text-ink"}`}
            >
              <Icon name={t.icon} />
              {t.label}
              <LinkHint />
            </Link>
          );
        })}
      </nav>
      {!logging && (
        <Link href={here ? `/vehicles/${here}/events/new` : "/log"} className="btn btn-main pointer-events-auto max-sm:size-[3.75rem] max-sm:rounded-[24px] max-sm:p-0 max-sm:shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.22),0_6px_24px_rgb(0_0_0/0.3)] sm:mr-1.5 sm:ml-auto sm:min-h-11">
          <Icon name="plus" className="size-7 sm:size-5" /><span className="max-sm:sr-only">Log an entry</span>
          <LinkHint />
        </Link>
      )}
    </div>
  );
}
