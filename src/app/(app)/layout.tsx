import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-32 sm:px-6 sm:pt-5 sm:pb-20">{children}</main>
    </>
  );
}
