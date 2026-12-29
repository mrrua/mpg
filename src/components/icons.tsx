const PATHS = {
  garage: "M3 20V9.500l9-5.500 9 5.500V20M7 20v-7h10v7M7 16.500h10",
  reports: "M4 20V11M10 20V4M16 20v-6M21 20H3",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5",
  plus: "M12 5v14M5 12h14",
  fuel: "M4 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14M3 20h12M7 8h4v3.500H7zM14 12h1.500a1.500 1.500 0 0 1 1.500 1.500V16a1.750 1.750 0 0 0 3.500 0V9l-3-3",
  service: "M14.500 6.500a4.200 4.200 0 0 1 5.300-1.200l-2.700 2.700 1 2 2 1 2.200-2.200a4.200 4.200 0 0 1-5.800 4.900L9 21.200A2.100 2.100 0 0 1 5.800 18l7.700-7.300a4.200 4.200 0 0 1 1-4.200z",
  expense: "M6 3.500h12V21l-3-2-3 2-3-2-3 2zM9.500 8.500h5M9.500 12.500h5",
  people: "M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.300 2.900-5.500 6.500-5.500s6.500 2.200 6.500 5.500M16 5a3.500 3.500 0 0 1 0 6.300M18 14.900c2.100.8 3.500 2.600 3.500 5.100",
  page: "M6 3.500h8l4 4V20.500H6zM13.500 3.500V8H18M9 12.500h6M9 16.500h6",
  swap: "M4 8.500h15M15 4.500l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  trip: "M6.500 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.500 7.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8.500 18.500H16a3.250 3.250 0 0 0 0-6.500H8a3.250 3.250 0 0 1 0-6.500h7.500",
  next: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  check: "M5 12.500l4.500 4.500L19 7.500",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`flex-none ${className}`} fill="none" stroke="currentColor" strokeWidth="2.100" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
