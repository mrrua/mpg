import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/next-page";
import { secureAddress } from "@/lib/secure-address";

/** Moves visitors from http to https, and tells pages their own address, so logging in can lead back to it.
 * Who may see what is still checked in lib/auth and lib/access. */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  const secure = secureAddress(request.headers.get("cf-visitor"), process.env.BETTER_AUTH_URL, path);
  if (secure) return NextResponse.redirect(secure, 308);
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, path);
  return NextResponse.next({ request: { headers } });
}

/** Every page. Not the API, the build's own files or pictures, which pages only ask for over https by then. */
export const config = { matcher: ["/((?!api/|_next/|.*\\.[a-z0-9]+$).*)"] };
