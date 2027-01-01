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
  return cloudflare.check(ip, family) ? "cloudflare" : "other";
}

const HEADERS = ["x-forwarded-for", "x-real-ip", "cf-connecting-ip", "cf-connecting-ipv6", "true-client-ip", "x-client-ip", "x-original-forwarded-for"];

/** Which address headers a request carries and what kind of address each holds. Never the addresses themselves. */
export function describeAddresses(headers: Headers) {
  const found = HEADERS.flatMap((name) => {
    const value = headers.get(name);
    if (value === null) return [];
    const parts = value.split(",");
    return `${name}=${parts.slice(0, 5).map(kind).join("+")}${parts.length > 5 ? "+more" : ""}`;
  });
  for (const name of ["forwarded", "cf-ray"]) if (headers.has(name)) found.push(`${name}=present`);
  return found.join(", ") || "none";
}

const MOST = 20;
const seen = new Set<string>();

/** Logs each different result once, so a log shows what the host passes on without filling up. */
export function noteAddresses(headers: Headers, log: (line: string) => void = console.log) {
  if (seen.size >= MOST) return;
  const found = describeAddresses(headers);
  if (seen.has(found)) return;
  seen.add(found);
  log(`Visitor address headers: ${found}`);
}
