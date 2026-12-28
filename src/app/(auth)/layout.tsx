import { Car } from "@/components/car";
import { Brand } from "@/components/chrome";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <div data-paint="yellow" className="painted flex items-end justify-between gap-4 rounded-b-[28px] px-5 pt-5 pb-4 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-start lg:rounded-none lg:p-12">
        <Brand href="/" className="text-4xl max-lg:mb-3" />
        <Car body="wagon" paint="yellow" road className="w-40 lg:order-last lg:w-full" />
        <p className="max-w-lg text-6xl leading-none font-extrabold tracking-tight text-balance max-lg:hidden xl:text-7xl" style={{ fontStretch: "116%" }}>Know what each mile costs</p>
      </div>
      <main className="mx-auto w-full max-w-md px-5 py-10 lg:self-center">{children}</main>
    </div>
  );
}
