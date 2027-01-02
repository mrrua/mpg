import { expect, test } from "vitest";
import { secureAddress } from "@/lib/secure-address";

test("only visitors Cloudflare saw on http are moved, and only to the app's own address", () => {
  const base = "https://mpg.example.com";
  expect(secureAddress('{"scheme":"http"}', base, "/login?next=%2Ftrip")).toBe("https://mpg.example.com/login?next=%2Ftrip");
  expect(secureAddress('{"scheme":"http"}', base, "//evil.example")).toBe("https://mpg.example.com//evil.example");
  for (const h of ['{"scheme":"https"}', "http", "null", null]) expect(secureAddress(h, base, "/")).toBeNull();
  expect(secureAddress('{"scheme":"http"}', "http://localhost:3000", "/")).toBeNull();
  expect(secureAddress('{"scheme":"http"}', undefined, "/")).toBeNull();
});
