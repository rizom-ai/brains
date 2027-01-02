/**
 * What a part of an address says once it is decoded; undefined when a percent
 * sign in it stands for nothing. `decodeURIComponent` throws there, so one
 * address that somebody else wrote would take down the page that shows it.
 */
export function percentDecoded(part: string): string | undefined {
  try {
    return decodeURIComponent(part);
  } catch {
    return undefined;
  }
}

const DID_WEB = "did:web:";

/**
 * The host and the path a `did:web` id names, decoded; undefined for any other
 * id, and for one that cannot be read.
 */
export function didWebParts(did: string): [string, ...string[]] | undefined {
  if (!did.startsWith(DID_WEB)) return undefined;
  const [host, ...path] = did
    .slice(DID_WEB.length)
    .split(":")
    .map(percentDecoded);
  return host && path.every((part) => part !== undefined)
    ? [host, ...path]
    : undefined;
}
