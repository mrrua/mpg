import { expect, test } from "vitest";
import { describeAddresses, noteAddresses } from "@/lib/address-check";

test("says what kind of address each header holds", () => {
  const d = (h: Record<string, string>) => describeAddresses(new Headers(h));
  expect(d({})).toBe("none");
  expect(d({ "user-agent": "x", cookie: "secret" })).toBe("none");
  expect(d({ "x-forwarded-for": "203.0.113.7, 172.64.80.1, 172.18.0.2" })).toBe("x-forwarded-for=other+cloudflare+private");
  expect(d({ "x-forwarded-for": "::ffff:172.18.0.2" })).toBe("x-forwarded-for=private");
  expect(d({ "cf-connecting-ip": "2001:db8::9", "x-real-ip": "2606:4700::1", "cf-ray": "abc" })).toBe("x-real-ip=cloudflare, cf-connecting-ip=other, cf-ray=present");
  expect(d({ "x-real-ip": "" })).toBe("x-real-ip=unreadable");
  expect(d({ "x-forwarded-for": Array(9).fill("10.0.0.1").join(",") })).toBe("x-forwarded-for=private+private+private+private+private+more");
});

test("never repeats an address or other text from a header", () => {
  const out = describeAddresses(new Headers({ "x-forwarded-for": "203.0.113.7, evil text", "x-real-ip": "2001:db8::9", forwarded: "for=203.0.113.7", "cf-ray": "abc123" }));
  for (const s of ["203.0", "2001", "evil", "abc123"]) expect(out).not.toContain(s);
});

test("logs each different result once, and stops after twenty", () => {
  const lines: string[] = [];
  const note = (v: string) => noteAddresses(new Headers({ "x-forwarded-for": v }), (l) => lines.push(l));
  note("203.0.113.7");
  note("203.0.113.8");
  expect(lines).toEqual(["Visitor address headers: x-forwarded-for=other"]);
  const kinds = ["203.0.113.7", "10.0.0.1", "172.64.80.1", "nope"];
  for (const a of kinds) for (const b of kinds) for (const c of kinds) note(`${a},${b},${c}`);
  expect(lines).toHaveLength(20);
});
