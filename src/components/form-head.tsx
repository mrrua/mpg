import { CarArt } from "./car-art";
import { BackLink } from "./chrome";

/** The painted strip on top of every form about a vehicle, so it's clear which one is being changed. */
export function FormHead({ v, title }: { v: { id: string; name: string; body: string; paint: string }; title: string }) {
  return (
    <header data-paint={v.paint} className="painted -mx-4 -mt-5 flex items-end justify-between gap-4 overflow-hidden rounded-b-[28px] px-5 pt-3 pb-5 sm:mx-0 sm:mt-0 sm:rounded-[28px] sm:px-8 sm:pt-4 sm:pb-6">
      <div className="min-w-0">
        <BackLink href={`/vehicles/${v.id}`}>{v.name}</BackLink>
        <h1 className="mt-1 sm:text-4xl">{title}</h1>
      </div>
      <CarArt v={v} className="w-32 flex-none sm:w-60" />
    </header>
  );
}
