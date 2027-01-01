import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { withVisitorAddress } from "@/lib/visitor-address";

export const { GET, POST } = toNextJsHandler((request: Request) => auth.handler(withVisitorAddress(request)));
