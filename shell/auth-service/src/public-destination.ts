/** One address a host name resolves to, as `dns.lookup` answers it. */
export interface ResolvedAddress {
  address: string;
  family: number;
}

/**
 * Whether a host name is this machine's own. Which addresses are public, and
 * the connection to the one checked, are `@brains/utils/safe-public-fetch`'s:
 * every fetch auth-service makes to an address a visitor named goes through it.
 */
export function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/u, "");
  return normalized === "localhost" || normalized.endsWith(".localhost");
}
