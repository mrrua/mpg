/** Where to go after logging in. Only invite links are followed, so the address can't be used to send people elsewhere. */
export const nextPage = (s: unknown) => (typeof s === "string" && /^\/invite\/[\w-]{20,64}$/.test(s) ? s : undefined);
export const withNext = (next?: string) => (next ? `?next=${encodeURIComponent(next)}` : "");
