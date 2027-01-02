import { z } from "@brains/utils/zod";

const ipv4 = z.ipv4();
const ipv6 = z.ipv6();

/** Caller supplies an address the host resolved, never a raw header or cookie.
 * /24 and /64 buckets intentionally limit address rotation within one network.
 */
export function peerNetwork(peer: string | undefined): string | undefined {
  if (!peer) return undefined;
  if (ipv4.safeParse(peer).success)
    return `v4:${peer.split(".").slice(0, 3).join(".")}`;
  if (!ipv6.safeParse(peer).success || peer.includes("%")) return undefined;
  const normalized = new URL(`http://[${peer}]`).hostname.slice(1, -1);
  const halves = normalized.split("::");
  const left = halves[0]?.split(":").filter(Boolean) ?? [];
  const right = halves[1]?.split(":").filter(Boolean) ?? [];
  const groups =
    halves.length === 1
      ? left
      : [
          ...left,
          ...Array<string>(8 - left.length - right.length).fill("0"),
          ...right,
        ];
  const numbers = groups.map((part) => Number.parseInt(part, 16));
  // IPv4-mapped IPv6 sockets must share the IPv4 quota bucket.
  if (numbers.slice(0, 5).every((part) => part === 0) && numbers[5] === 65535) {
    const high = numbers[6];
    const low = numbers[7];
    if (high === undefined || low === undefined) return undefined;
    return `v4:${high >>> 8}.${high & 255}.${low >>> 8}`;
  }
  return `v6:${numbers
    .slice(0, 4)
    .map((part) => part.toString(16))
    .join(":")}`;
}

/** Loopback or private-network socket peers: where a TLS-terminating proxy the
 * deployment runs (Kamal's, on the container network) connects from. A public
 * peer is never a trusted proxy, whatever it claims in headers.
 */
export function isPrivatePeer(peer: string | undefined): boolean {
  if (!peer) return false;
  if (ipv6.safeParse(peer).success && !peer.includes("%"))
    if (new URL(`http://[${peer}]`).hostname === "[::1]") return true;
  const network = peerNetwork(peer);
  if (!network) return false;
  if (network.startsWith("v4:")) {
    const [a, b] = network.slice(3).split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      (a === 172 && b !== undefined && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  // Unique local IPv6 addresses (fc00::/7).
  const first = Number.parseInt(network.slice(3).split(":")[0] ?? "", 16);
  return (first & 0xfe00) === 0xfc00;
}

/**
 * An address no visitor has on the internet: this machine's, a private
 * network's, a link's own, or one that a carrier or a VPN hands out
 * (100.64.0.0/10). It stands for a proxy the brain was not told about, and so
 * for every visitor at once, or for somebody beside the brain. A limit on one
 * network must leave it out, or it would be everyone's.
 */
export function isLocalAddress(address: string | undefined): boolean {
  // A link-local address may name its interface: fe80::1%eth0.
  const plain = address?.split("%")[0];
  if (isPrivatePeer(plain)) return true;
  const network = peerNetwork(plain);
  if (!network) return false;
  if (network.startsWith("v4:")) {
    const [a, b = 0] = network.slice(3).split(".").map(Number);
    return (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  const first = Number.parseInt(network.slice(3).split(":")[0] ?? "", 16);
  return (first & 0xffc0) === 0xfe80;
}

/** The network a visitor counts under, and whether it has limits of its own. */
export interface CountedNetwork {
  readonly name: string;
  /** False for a local address: only the limits for the whole site hold. */
  readonly limited: boolean;
}

/** What every visitor at a local address counts under. */
export const LOCAL_NETWORK: CountedNetwork = { name: "local", limited: false };

/**
 * Whose limits a visitor draws on, by the address the host resolved; undefined
 * when it resolved none. Every limit on one network asks this, so that none of
 * them becomes everyone's behind a proxy the brain was not told about.
 */
export function countedNetwork(
  address: string | undefined,
): CountedNetwork | undefined {
  if (isLocalAddress(address)) return LOCAL_NETWORK;
  const name = peerNetwork(address);
  return name ? { name, limited: true } : undefined;
}

const isAddress = (value: string | undefined): value is string =>
  value !== undefined &&
  (ipv4.safeParse(value).success ||
    (ipv6.safeParse(value).success && !value.includes("%")));

/**
 * What is in front of the brain, so which one header names the visitor:
 * `cloudflare` (the deployment path: Cloudflare, through the brain's own
 * Kamal proxy) trusts `CF-Connecting-IP`; `reverse-proxy` (a proxy that sets
 * `X-Forwarded-For`, without Cloudflare) trusts the last forwarded entry;
 * `none` (exposed directly) trusts no header.
 */
export const trustedProxySchema: z.ZodEnum<{
  cloudflare: "cloudflare";
  "reverse-proxy": "reverse-proxy";
  none: "none";
}> = z.enum(["cloudflare", "reverse-proxy", "none"]);

export type TrustedProxy = z.output<typeof trustedProxySchema>;

/** The generated deployment puts Cloudflare in front. */
export const DEFAULT_TRUSTED_PROXY: TrustedProxy = "cloudflare";

/** Whether `X-Forwarded-Host` may name the host a request was made to: only
 * from a private peer, where the configured proxy connects from. With no
 * proxy, only from this machine, whose processes could send any Host anyway.
 */
export function trustsForwardedHost(
  peer: string | undefined,
  proxy: TrustedProxy,
): boolean {
  if (proxy !== "none") return isPrivatePeer(peer);
  return isLoopbackPeer(peer);
}

/** A socket peer on this machine. */
export function isLoopbackPeer(peer: string | undefined): boolean {
  return peerNetwork(peer) === "v4:127.0.0" || peer === "::1";
}

/** What a proxy adds when it passes a visitor's request on. */
const FORWARDING_HEADERS = [
  "forwarded",
  "via",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "cf-connecting-ip",
];

/**
 * Whether a request was made on this machine to its own address, as a deploy
 * script inside the container makes it. A proxy on this machine also connects
 * from loopback, but names itself in a header or keeps the visitor's Host.
 */
export function isOwnMachineRequest(
  peer: string | undefined,
  headers: Headers,
): boolean {
  if (!isLoopbackPeer(peer)) return false;
  if (FORWARDING_HEADERS.some((name) => headers.has(name))) return false;
  const host = headers.get("host")?.replace(/:\d+$/, "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

/**
 * Whether a request that came from a local address was passed on for somebody
 * else: it names a proxy in a header, or asks for a public name. Somebody on
 * this machine and a container beside the brain do neither.
 */
export function cameThroughProxy(headers: Headers): boolean {
  if (FORWARDING_HEADERS.some((name) => headers.has(name))) return true;
  const host = headers.get("host")?.replace(/:\d+$/, "").toLowerCase() ?? "";
  return (
    host.includes(".") &&
    !host.endsWith(".localhost") &&
    !host.startsWith("[") &&
    !ipv4.safeParse(host).success
  );
}

/** The visitor's own address. Only a private peer, where the configured proxy
 * connects from, has its headers read, and only the one header that proxy
 * sets: a client's copy of another header passes through it unchanged.
 * Earlier forwarded entries are the client's to forge. A public peer, or any
 * peer with no proxy configured, is the visitor itself. */
export function visitorAddress(
  peer: string | undefined,
  headers: Headers,
  proxy: TrustedProxy,
): string | undefined {
  if (!peer || proxy === "none" || !isPrivatePeer(peer)) return peer;
  const claimed =
    proxy === "cloudflare"
      ? headers.get("cf-connecting-ip")?.trim()
      : headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return isAddress(claimed) ? claimed : peer;
}
