import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/next-page";

/** Tells pages their own address, so logging in can lead back to it. Who may see what is still checked in lib/auth and lib/access. */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/deleted", "/garage", "/log", "/reports", "/settings", "/trip", "/vehicles/:path*"] };
