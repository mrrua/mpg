"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatUnitPrice } from "@/lib/units";

/** Slot 1 to 8. A vehicle or category keeps its slot whatever the filters are. */
export type Series = { key: string; name: string; slot: number };
type Row = { x: number } & Record<string, number | null>;
type Kind = "unitPrice" | "money" | "number";
type Props = { rows: Row[]; series: Series[]; kind: Kind; currency: string; x: "month" | "day" };

const color = (slot: number) => `var(--s${slot})`;

function format(value: number, kind: Kind, currency: string, axis = false) {
  if (kind === "number") return value.toLocaleString("en-US", { maximumFractionDigits: axis ? 0 : 1 });
  const money = { style: "currency", currency } as const;
  if (kind === "money") return value.toLocaleString("en-US", axis ? { ...money, maximumFractionDigits: 0, notation: Math.abs(value) >= 10000 ? "compact" : "standard" } : money);
  return formatUnitPrice(value, { currency }, { short: axis });
}
const label = (x: number, by: "month" | "day") =>
  new Date(x).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric", ...(by === "day" ? { day: "numeric" } : {}) });

const axis = { stroke: "var(--line)", tick: { fill: "var(--muted)", fontSize: 13 }, tickLine: false } as const;
const xAxis = { ...axis, tickMargin: 8, height: 36 } as const;

function Tip({ active, label: x, payload, p }: { active?: boolean; label?: unknown; payload?: readonly { dataKey?: unknown; value?: unknown }[]; p: Props }) {
  if (!active || !payload?.length) return null;
  const shown = p.series.flatMap((s) => {
    const v = payload.find((i) => i.dataKey === s.key)?.value;
    return typeof v === "number" ? [{ ...s, v }] : [];
  });
  if (!shown.length) return null;
  return (
    <div className="glass rounded-2xl px-3 py-2 text-sm">
      <p className="text-muted">{label(Number(x), p.x)}</p>
      {shown.map((s) => (
        <p key={s.key} className="flex items-center gap-2">
          <span className="h-0.5 w-3.5" style={{ background: color(s.slot) }} />
          <strong className="num">{format(s.v, p.kind, p.currency)}</strong>
          <span className="text-muted">{s.name}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ series, line }: { series: Series[]; line?: boolean }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-2">
          <span className={line ? "h-1 w-4 rounded-full" : "size-3 rounded-[4px]"} style={{ background: color(s.slot) }} />{s.name}
        </li>
      ))}
    </ul>
  );
}

function Table({ p }: { p: Props }) {
  return (
    <details className="mt-3">
      <summary className="link link-tap">Show the numbers</summary>
      <div className="mt-3 max-h-80 overflow-auto">
        <table className="table table-flush">
          <thead><tr><th>{p.x === "month" ? "Month" : "Date"}</th>{p.series.map((s) => <th key={s.key} className="r">{s.name}</th>)}</tr></thead>
          <tbody>
            {p.rows.map((r, i) => (
              <tr key={i}><td className="whitespace-nowrap">{label(r.x, p.x)}</td>{p.series.map((s) => <td key={s.key} className="r">{r[s.key] == null ? "–" : format(r[s.key]!, p.kind, p.currency)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Fuel economy barely moves between tanks. The scale keeps a sensible height, so a small wobble looks small. */
function scale(p: Props) {
  if (p.kind !== "number") return { domain: [0, "auto"] as [number, "auto"] };
  const all = p.rows.flatMap((r) => p.series.map((s) => r[s.key])).filter((v): v is number => typeof v === "number");
  if (!all.length) return {};
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const pad = Math.max(0, (Math.max(2, hi * 0.15) - (hi - lo)) / 2);
  const step = Math.max(1, Math.ceil((hi - lo + pad * 2) / 4));
  const from = Math.max(0, Math.floor((lo - pad) / step) * step);
  const ticks = [from];
  while (ticks.at(-1)! < hi + pad) ticks.push(ticks.at(-1)! + step);
  return { domain: [from, ticks.at(-1)!], ticks };
}

export function TrendChart(p: Props) {
  // Over a few months, month names would repeat along the bottom.
  const close = p.x === "day" && p.rows.length > 0 && p.rows.at(-1)!.x - p.rows[0].x < 150 * 86_400_000;
  const tick = (x: number) => (close ? new Date(x).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) : label(x, "month"));
  return (
    <>
      <Legend series={p.series} line />
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={p.rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="x" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={tick} minTickGap={36} {...xAxis} />
          <YAxis width={56} axisLine={false} {...scale(p)} tickFormatter={(v) => format(v, p.kind, p.currency, true)} {...axis} />
          <Tooltip content={(t) => <Tip active={t.active} label={t.label} payload={t.payload} p={p} />} cursor={{ stroke: "var(--field)" }} />
          {p.series.map((s) => (
            <Line key={s.key} dataKey={s.key} stroke={color(s.slot)} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" connectNulls isAnimationActive={false}
              dot={p.rows.length <= 24 ? { r: 4, fill: color(s.slot), stroke: "var(--surface)", strokeWidth: 2 } : false}
              activeDot={{ r: 5, fill: color(s.slot), stroke: "var(--surface)", strokeWidth: 2 }} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <Table p={p} />
    </>
  );
}

export function StackChart(p: Props) {
  return (
    <>
      <Legend series={p.series} />
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={p.rows} stackOffset="sign" margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="x" tickFormatter={(x) => label(x, "month")} minTickGap={24} {...xAxis} />
          <YAxis width={56} axisLine={false} tickFormatter={(v) => format(v, p.kind, p.currency, true)} {...axis} />
          <Tooltip content={(t) => <Tip active={t.active} label={t.label} payload={t.payload} p={p} />} cursor={{ fill: "var(--line)", opacity: 0.4 }} />
          {p.series.map((s) => <Bar key={s.key} dataKey={s.key} stackId="all" fill={color(s.slot)} stroke="var(--surface)" strokeWidth={1} maxBarSize={36} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
      <Table p={p} />
    </>
  );
}
