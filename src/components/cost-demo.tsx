"use client";
import { useState } from "react";

const MILES = 12_000;
const COSTS = [
  { name: "Fuel", dollars: 1440 },
  { name: "Maintenance", dollars: 312 },
  { name: "Tires", dollars: 180 },
  { name: "Insurance", dollars: 1380 },
  { name: "Registration", dollars: 120 },
];

/** The app's main idea in miniature: pick what counts, and the cost per mile follows. */
export function CostDemo() {
  const [on, setOn] = useState(() => new Set(COSTS.map((c) => c.name)));
  const total = COSTS.reduce((n, c) => n + (on.has(c.name) ? c.dollars : 0), 0);
  const toggle = (name: string) => {
    const next = new Set(on);
    if (!next.delete(name)) next.add(name);
    setOn(next);
  };
  return (
    <div>
      <div className="sign">
        <div className="px-6 pt-6 pb-4 sm:px-8">
          <p className="text-lg leading-tight font-semibold">Cost per mile</p>
          <p className="num mt-2 text-7xl leading-none font-extrabold tracking-tight sm:text-8xl" role="status">${(total / MILES).toFixed(3)}</p>
          <p className="num mt-3">${total.toLocaleString("en-US")} over {MILES.toLocaleString("en-US")} miles</p>
        </div>
      </div>
      <fieldset className="mt-4">
        <legend className="text-muted">An example year with one car. Choose what counts:</legend>
        <div className="mt-2 grid gap-x-8 sm:grid-cols-2">
          {COSTS.map((c) => (
            <label key={c.name} className="check border-b border-line">
              <input type="checkbox" checked={on.has(c.name)} onChange={() => toggle(c.name)} />
              <span className="flex-1">{c.name}</span>
              <span className="num text-muted">${c.dollars.toLocaleString("en-US")}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
