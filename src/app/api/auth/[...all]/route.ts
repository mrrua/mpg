import { toNextJsHandler } from "better-auth/next-js";
import { noteAddresses } from "@/lib/address-check";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler((request: Request) => {
  noteAddresses(request.headers);
  return auth.handler(request);
});
