/** The page being asked for, passed along by proxy.ts. */
export const PATH_HEADER = "x-mpg-path";

const INVITE = /^\/invite\/[\w-]{20,64}$/;
const APP = /^\/(deleted|garage|log|reports|settings|trip|vehicles)(\/[\w-]+)*(\?[\w=&%.+-]*)?$/;

/** Signing up only leads on to an invite. */
export const invitePage = (s: unknown) => (typeof s === "string" && INVITE.test(s) ? s : undefined);
/** Where to go after logging in. Only the app's own pages are followed, so the address can't be used to send people elsewhere. */
export const nextPage = (s: unknown) => invitePage(s) ?? (typeof s === "string" && s.length <= 500 && APP.test(s) ? s : undefined);
export const withNext = (next?: string) => (next ? `?next=${encodeURIComponent(next)}` : "");
