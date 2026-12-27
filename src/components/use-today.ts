import { useEffect } from "react";

/** Fills in today's date by the person's own clock, which the server can't know. */
export function useToday(wanted: boolean, set: (date: string) => void) {
  useEffect(() => {
    if (!wanted) return;
    const d = new Date();
    set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    // Once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
