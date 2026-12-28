import { ViewTransition } from "react";
import { Car } from "./car";

/** A vehicle from the garage. The same car on two pages moves from one place to the other. */
export function CarArt({ v, className }: { v: { id: string; body: string; paint: string }; className?: string }) {
  return <ViewTransition name={`car-${v.id}`} share="car" default="none"><Car body={v.body} paint={v.paint} className={className} road /></ViewTransition>;
}
