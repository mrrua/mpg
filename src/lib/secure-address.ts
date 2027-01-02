/** Where to send someone who came over http. Null when they shouldn't be moved.
 * Only Cloudflare's own word counts: a proxy closer to the app often says http for everyone, and following that would go round forever. */
export function secureAddress(cfVisitor: string | null, base: string | undefined, path: string): string | null {
  if (!cfVisitor || !base?.startsWith("https://")) return null;
  try {
    return (JSON.parse(cfVisitor) as { scheme?: unknown } | null)?.scheme === "http" ? new URL(base).origin + path : null;
  } catch {
    return null;
  }
}
