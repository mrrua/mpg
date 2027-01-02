import { KeepLogin } from "@/components/keep-login";
import { Nav } from "@/components/nav";
import { SavedNote } from "@/components/saved-note";
import { TimeZone } from "@/components/time-zone";
import { requireUser } from "@/lib/auth";
import { timeZoneOf } from "@/lib/store";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <a href="#main" className="btn btn-main sr-only z-40 focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:inline-flex focus:px-5">Skip to content</a>
      <Nav />
      <main id="main" tabIndex={-1} className="outline-none mx-auto w-full max-w-6xl px-4 pt-5 pb-32 sm:px-6 sm:pt-7 sm:pb-20">{children}</main>
      <SavedNote />
      <KeepLogin />
      <TimeZone known={timeZoneOf(user.id)} />
    </>
  );
}
