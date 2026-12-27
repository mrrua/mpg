"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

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
  const digits = new Intl.NumberFormat("en-US", money).resolvedOptions().maximumFractionDigits! + (axis ? 0 : 1);
  return value.toLocaleString("en-US", { ...money, minimumFractionDigits: digits, maximumFractionDigits: digits });
}
const label = (x: number, by: "month" | "day") =>
  new Date(x).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric", ...(by === "day" ? { day: "numeric" } : {}) });

const axis = { stroke: "var(--line)", tick: { fill: "var(--muted)", fontSize: 13 }, tickLine: false } as const;

function Tip({ active, label: x, payload, p }: { active?: boolean; label?: unknown; payload?: readonly { dataKey?: unknown; value?: unknown }[]; p: Props }) {
  if (!active || !payload?.length) return null;
  const shown = p.series.flatMap((s) => {
    const v = payload.find((i) => i.dataKey === s.key)?.value;
    return typeof v === "number" ? [{ ...s, v }] : [];
  });
  if (!shown.length) return null;
  return (
    <div className="panel px-3 py-2 text-sm shadow-lg">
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
          <span className={line ? "h-0.5 w-4" : "size-2.5 rounded-xs"} style={{ background: color(s.slot) }} />{s.name}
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
            {p.rows.map((r) => (
              <tr key={r.x}><td className="whitespace-nowrap">{label(r.x, p.x)}</td>{p.series.map((s) => <td key={s.key} className="r">{r[s.key] == null ? "–" : format(r[s.key]!, p.kind, p.currency)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function TrendChart(p: Props) {
  return (
    <>
      <Legend series={p.series} line />
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={p.rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="x" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(x) => label(x, "month")} minTickGap={36} {...axis} />
          <YAxis width={56} axisLine={false} domain={p.kind === "number" ? ["auto", "auto"] : [0, "auto"]} tickFormatter={(v) => format(v, p.kind, p.currency, true)} {...axis} />
          <Tooltip content={(t) => <Tip active={t.active} label={t.label} payload={t.payload} p={p} />} cursor={{ stroke: "var(--field)" }} />
          {p.series.map((s) => (
            <Line key={s.key} dataKey={s.key} stroke={color(s.slot)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" connectNulls isAnimationActive={false}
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
          <XAxis dataKey="x" tickFormatter={(x) => label(x, "month")} minTickGap={24} {...axis} />
          <YAxis width={56} axisLine={false} tickFormatter={(v) => format(v, p.kind, p.currency, true)} {...axis} />
          <Tooltip content={(t) => <Tip active={t.active} label={t.label} payload={t.payload} p={p} />} cursor={{ fill: "var(--line)", opacity: 0.4 }} />
          {p.series.map((s) => <Bar key={s.key} dataKey={s.key} stackId="all" fill={color(s.slot)} stroke="var(--surface)" strokeWidth={1} maxBarSize={24} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
      <Table p={p} />
    </>
  );
}
