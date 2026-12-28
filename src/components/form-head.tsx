import { CarArt } from "./car-art";
import { BackLink } from "./chrome";

/** The painted strip on top of every form about a vehicle, so it's clear which one is being changed. */
export function FormHead({ v, title }: { v: { id: string; name: string; body: string; paint: string }; title: string }) {
  return (
    <>
      <div data-paint={v.paint} className="paint-page" aria-hidden />
      <header data-paint={v.paint} className="painted -mx-4 -mt-5 flex items-end justify-between gap-4 px-5 pt-3 pb-1 sm:mx-0 sm:mt-0 sm:px-3 sm:pt-0">
        <div className="min-w-0">
          <BackLink href={`/vehicles/${v.id}`}>{v.name}</BackLink>
          <h1 className="mt-1 sm:text-5xl">{title}</h1>
        </div>
        <CarArt v={v} className="w-36 flex-none sm:w-80" />
      </header>
    </>
  );
}
