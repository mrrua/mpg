import { BlockList, isIP } from "node:net";

// From https://www.cloudflare.com/ips/
const CLOUDFLARE =
  "173.245.48.0/20,103.21.244.0/22,103.22.200.0/22,103.31.4.0/22,141.101.64.0/18,108.162.192.0/18,190.93.240.0/20,188.114.96.0/20,197.234.240.0/22,198.41.128.0/17,162.158.0.0/15,104.16.0.0/13,104.24.0.0/14,172.64.0.0/13,131.0.72.0/22,2400:cb00::/32,2606:4700::/32,2803:f800::/32,2405:b500::/32,2405:8100::/32,2a06:98c0::/29,2c0f:f248::/32";
const PRIVATE = "10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.0/8,169.254.0.0/16,100.64.0.0/10,::1/128,fc00::/7,fe80::/10";

function list(ranges: string) {
  const l = new BlockList();
  for (const r of ranges.split(",")) {
    const [net, bits] = r.split("/");
    l.addSubnet(net, Number(bits), isIP(net) === 6 ? "ipv6" : "ipv4");
  }
  return l;
}
const cloudflare = list(CLOUDFLARE);
const privateNets = list(PRIVATE);

function kind(value: string) {
  const ip = value.trim().replace(/^::ffff:(?=\d+\.)/i, "");
  const v = isIP(ip);
  if (!v) return "unreadable";
  const family = v === 6 ? "ipv6" : "ipv4";
  if (privateNets.check(ip, family)) return "private";
  return cloudflare.check(ip, family) ? "cloudflare" : "outside";
}

/**
 * The visitor's address as Cloudflare reports it, for hosts such as Caravela that only put their own address in
 * X-Forwarded-For. It's believed only when X-Real-IP, which the host sets, shows the request came from Cloudflare.
 * Null means X-Forwarded-For should be used as it is.
 */
export function cloudflareVisitor(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded && !forwarded.split(",").every((a) => kind(a) === "private")) return null;
  if (kind(headers.get("x-real-ip") ?? "") !== "cloudflare") return null;
  const visitor = headers.get("cf-connecting-ip")?.trim() ?? "";
  // Cloudflare's own ranges are allowed: its WARP app gives visitors addresses in them.
  return ["outside", "cloudflare"].includes(kind(visitor)) ? visitor : null;
}

/** The same request, with the visitor's address where the login limits look for it. */
export function withVisitorAddress(request: Request) {
  const visitor = cloudflareVisitor(request.headers);
  if (!visitor) return request;
  const headers = new Headers(request.headers);
  headers.set("x-forwarded-for", visitor);
  return new Request(request, { headers });
}
