import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-5xl px-4 pt-6 pb-28 sm:pt-10 sm:pb-16">{children}</main>
    </>
  );
}
