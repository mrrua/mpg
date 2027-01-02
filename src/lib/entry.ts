/** The dates an entry can have. Anything further out is a typo, and every month up to it would have to be worked out. */
export const plausibleDate = (iso: string) => iso.length === 10 && iso >= "1900-01-01" && iso <= "2100-01-01";

/** A plausible date that's in the calendar, unlike February 31. */
export const realDate = (iso: string) => {
  const at = plausibleDate(iso) ? Date.parse(`${iso}T00:00:00Z`) : NaN;
  return !Number.isNaN(at) && new Date(at).toISOString().startsWith(iso);
};

/** Reads a number typed into a form.
 * "thousands": a comma before three digits groups thousands, as in 45,231.
 * "decimal": a lone comma is a decimal point, as in 3,459 per liter. */
export function parseEntry(text: string, comma: "thousands" | "decimal"): number | null {
  let s = text.replace(/[\s$€£¥]/g, "");
  if (s.includes(",")) {
    if (s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else if (comma === "thousands" && /^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
    else s = s.replace(",", ".");
  }
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}
