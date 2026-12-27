import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-12 sm:py-20">
      <Link href="/" className="sign mb-8 block" aria-label="mpg home">
        <div className="px-5 pt-4 pb-3">
          <p className="text-3xl font-extrabold tracking-tight">mpg</p>
          <p className="font-semibold">Know what each mile costs</p>
        </div>
      </Link>
      {children}
    </main>
  );
}
