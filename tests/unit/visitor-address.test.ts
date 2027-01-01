import { expect, test } from "vitest";
import { cloudflareVisitor, withVisitorAddress } from "@/lib/visitor-address";

const visitor = (h: Record<string, string>) => cloudflareVisitor(new Headers(h));
const caravela = { "x-forwarded-for": "172.18.0.2", "x-real-ip": "172.64.80.1", "cf-connecting-ip": "203.0.113.7" };

test("uses the address Cloudflare reports when the host only passes on its own", () => {
  expect(visitor(caravela)).toBe("203.0.113.7");
  expect(visitor({ ...caravela, "x-forwarded-for": "::ffff:172.18.0.2" })).toBe("203.0.113.7");
  expect(visitor({ ...caravela, "x-real-ip": "2606:4700::1", "cf-connecting-ip": "2001:db8::9" })).toBe("2001:db8::9");
  expect(visitor({ ...caravela, "cf-connecting-ip": "104.28.1.1" })).toBe("104.28.1.1");
});

test("doesn't believe it unless the request came from Cloudflare", () => {
  expect(visitor({ ...caravela, "x-real-ip": "198.51.100.1" })).toBeNull();
  expect(visitor({ ...caravela, "x-real-ip": "172.18.0.5" })).toBeNull();
  expect(visitor({ ...caravela, "x-real-ip": "172.64.80.1, 198.51.100.1" })).toBeNull();
  expect(visitor({ "x-forwarded-for": "172.18.0.2", "cf-connecting-ip": "203.0.113.7" })).toBeNull();
});

test("leaves X-Forwarded-For alone when it has an outside address, or there's nothing better", () => {
  expect(visitor({ ...caravela, "x-forwarded-for": "198.51.100.1" })).toBeNull();
  expect(visitor({ ...caravela, "x-forwarded-for": "198.51.100.1, 172.18.0.2" })).toBeNull();
  for (const bad of ["", "nope", "10.0.0.1", "203.0.113.7, 203.0.113.8"]) expect(visitor({ ...caravela, "cf-connecting-ip": bad })).toBeNull();
  const plain = new Request("http://localhost/", { headers: { "x-forwarded-for": "198.51.100.1" } });
  expect(withVisitorAddress(plain)).toBe(plain);
});

test("passes the rest of the request on unchanged", async () => {
  const sent = new Request("http://localhost/api", { method: "POST", body: "typed", headers: { ...caravela, cookie: "a=b" } });
  const got = withVisitorAddress(sent);
  expect([got.url, got.method, got.headers.get("cookie"), got.headers.get("x-forwarded-for")]).toEqual(["http://localhost/api", "POST", "a=b", "203.0.113.7"]);
  expect(await got.text()).toBe("typed");
});
