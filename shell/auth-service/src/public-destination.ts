import { isIP } from "node:net";

export interface ResolvedAddress {
  address: string;
  family: number;
}

/**
 * Whether a URL points at the public internet: not a local host name, and
 * every address it resolves to public. Every fetch auth-service makes to an
 * address a visitor named passes this first, so a visitor cannot make the
 * brain reach its own network.
 */
export async function isPublicDestination(
  url: URL,
  resolveAddresses: (hostname: string) => Promise<ResolvedAddress[]>,
): Promise<boolean> {
  if (isLocalHostname(url.hostname)) return false;
  const hostname = url.hostname.replace(/^\[|\]$/gu, "");
  const literalFamily = isIP(hostname);
  const addresses = literalFamily
    ? [{ address: hostname, family: literalFamily }]
    : await resolveAddresses(hostname);
  return (
    addresses.length > 0 &&
    addresses.every(({ address }) => isPublicAddress(address))
  );
}

export function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/u, "");
  return normalized === "localhost" || normalized.endsWith(".localhost");
}

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return isPublicIpv4(address);
  if (family === 6) return isPublicIpv6(address);
  return false;
}

function isPublicIpv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  const [first = 0, second = 0] = octets;
  return !(
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    first >= 224
  );
}

function isPublicIpv6(address: string): boolean {
  const segments = parseIpv6Segments(address);
  if (!segments) return false;

  const [first = 0] = segments;
  const isUnspecified = segments.every((segment) => segment === 0);
  const isLoopback =
    segments.slice(0, 7).every((segment) => segment === 0) && segments[7] === 1;
  if (
    isUnspecified ||
    isLoopback ||
    (first & 0xfe00) === 0xfc00 ||
    (first & 0xffc0) === 0xfe80 ||
    (first & 0xff00) === 0xff00
  ) {
    return false;
  }

  const hasIpv4Prefix =
    segments.slice(0, 5).every((segment) => segment === 0) &&
    (segments[5] === 0 || segments[5] === 0xffff);
  if (!hasIpv4Prefix) return true;

  const high = segments[6] ?? 0;
  const low = segments[7] ?? 0;
  return isPublicIpv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
}

function parseIpv6Segments(address: string): number[] | undefined {
  let normalized = address.toLowerCase();
  const dottedIpv4 = normalized.match(/(\d+\.\d+\.\d+\.\d+)$/u)?.[1];
  if (dottedIpv4) {
    const octets = dottedIpv4.split(".").map(Number);
    const high = (((octets[0] ?? 0) << 8) | (octets[1] ?? 0)).toString(16);
    const low = (((octets[2] ?? 0) << 8) | (octets[3] ?? 0)).toString(16);
    normalized = normalized.replace(dottedIpv4, `${high}:${low}`);
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return undefined;
  const left = parseHextets(halves[0] ?? "");
  const right = parseHextets(halves[1] ?? "");
  if (!left || !right) return undefined;
  if (halves.length === 1) return left.length === 8 ? left : undefined;

  const missing = 8 - left.length - right.length;
  return missing >= 1
    ? [...left, ...Array<number>(missing).fill(0), ...right]
    : undefined;
}

function parseHextets(value: string): number[] | undefined {
  if (value === "") return [];
  const segments = value.split(":");
  if (segments.some((segment) => !/^[0-9a-f]{1,4}$/u.test(segment))) {
    return undefined;
  }
  return segments.map((segment) => Number.parseInt(segment, 16));
}
