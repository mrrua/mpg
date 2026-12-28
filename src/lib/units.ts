export type DistanceUnit = "mi" | "km";
export type VolumeUnit = "gal_us" | "gal_uk" | "l";
export type Prefs = { distanceUnit: DistanceUnit; volumeUnit: VolumeUnit; currency: string };

export const DEFAULT_PREFS: Prefs = { distanceUnit: "mi", volumeUnit: "gal_us", currency: "USD" };

const METRES: Record<DistanceUnit, number> = { mi: 1609.344, km: 1000 };
const MILLILITRES: Record<VolumeUnit, number> = { gal_us: 3785.411784, gal_uk: 4546.09, l: 1000 };

export const DISTANCE_LABEL: Record<DistanceUnit, string> = { mi: "Miles", km: "Kilometers" };
export const VOLUME_LABEL: Record<VolumeUnit, string> = { gal_us: "US gallons", gal_uk: "UK gallons", l: "Liters" };
export const volumeShort = (u: VolumeUnit) => (u === "l" ? "L" : "gal");
export const distanceWord = (u: DistanceUnit) => (u === "mi" ? "mile" : "km");

export const CURRENCIES = [
  "USD", "EUR", "GBP", "CAD", "AUD", "NZD", "MXN", "BRL", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF",
  "INR", "ZAR", "SGD", "HKD", "KRW", "PHP", "THB", "TRY", "ILS", "AED", "KWD",
];

export const toMetres = (value: number, u: DistanceUnit) => Math.round(value * METRES[u]);
export const fromMetres = (m: number, u: DistanceUnit) => m / METRES[u];
export const toMillilitres = (value: number, u: VolumeUnit) => Math.round(value * MILLILITRES[u]);
export const fromMillilitres = (ml: number, u: VolumeUnit) => ml / MILLILITRES[u];
/** Money is stored in thousandths, which covers every currency's decimals. */
export const toMilli = (value: number) => Math.round(value * 1000);
export const fromMilli = (milli: number) => milli / 1000;

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));
/** Plain numbers for form fields. */
export const distanceInput = (m: number, u: DistanceUnit) => trim(fromMetres(m, u), 1);
export const volumeInput = (ml: number, u: VolumeUnit) => trim(fromMillilitres(ml, u), 3);
export const moneyInput = (milli: number) => trim(fromMilli(milli), 3);

const LOCALE = "en-US";

export function formatDistance(m: number, p: Prefs) {
  return `${Math.round(fromMetres(m, p.distanceUnit)).toLocaleString(LOCALE)} ${p.distanceUnit}`;
}
export function formatVolume(ml: number, p: Prefs) {
  const n = fromMillilitres(ml, p.volumeUnit).toLocaleString(LOCALE, { maximumFractionDigits: 3 });
  return `${n} ${volumeShort(p.volumeUnit)}`;
}
export function formatMoney(milli: number, p: Prefs, opts: { whole?: boolean } = {}) {
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: p.currency,
    ...(opts.whole ? { maximumFractionDigits: 0, minimumFractionDigits: 0 } : {}),
  }).format(fromMilli(milli));
}
const CENTS = new Set(["USD", "CAD", "AUD", "NZD"]);
/** Cost per mile. Under a dollar it reads as cents, which is how people talk about it: 28.6¢.
 * Other currencies get one more decimal than ordinary prices. */
export function formatUnitPrice(value: number, p: { currency: string }, opts: { short?: boolean } = {}) {
  if (CENTS.has(p.currency) && Math.abs(value) < 0.9995) {
    const cents = (value * 100).toFixed(1);
    return `${opts.short ? cents.replace(/\.0$/, "") : cents}¢`;
  }
  const money = { style: "currency", currency: p.currency } as const;
  const digits = new Intl.NumberFormat(LOCALE, money).resolvedOptions().maximumFractionDigits! + (opts.short ? 0 : 1);
  return new Intl.NumberFormat(LOCALE, { ...money, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}
/** Thousandths per metre, to main currency units per mile or km. */
export const costPerDistance = (milliPerMetre: number, u: DistanceUnit) => (milliPerMetre * METRES[u]) / 1000;

export function efficiencyLabel(p: Prefs) {
  if (p.distanceUnit === "km" && p.volumeUnit === "l") return "L/100 km";
  if (p.distanceUnit === "mi" && p.volumeUnit !== "l") return "MPG";
  return `${p.distanceUnit}/${volumeShort(p.volumeUnit)}`;
}
export function efficiencyValue(metres: number, ml: number, p: Prefs) {
  const d = fromMetres(metres, p.distanceUnit);
  const v = fromMillilitres(ml, p.volumeUnit);
  return p.distanceUnit === "km" && p.volumeUnit === "l" ? (v / d) * 100 : d / v;
}
export const formatEfficiency = (metres: number, ml: number, p: Prefs) =>
  `${efficiencyValue(metres, ml, p).toFixed(1)} ${efficiencyLabel(p)}`;

export const formatMonth = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString(LOCALE, { timeZone: "UTC", year: "numeric", month: "long" });

export function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(LOCALE, {
    timeZone: "UTC", year: "numeric", month: "short", day: "numeric",
  });
}
