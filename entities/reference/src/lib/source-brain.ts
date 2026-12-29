/**
 * The brain a reference's source is on, by its domain, as an address names
 * it. A `did:web` DID names its domain; any other DID (a `did:plc`), or
 * none, says nothing of where the brain is, so the brain is the host of the
 * page the reference sends a reader to, on the author's own brain.
 */
export function brainOfSource(did: string | undefined, url: string): string {
  const web = /^did:web:([^:]+)/.exec(did ?? "")?.[1];
  return (
    web !== undefined ? decodeURIComponent(web) : new URL(url).host
  ).toLowerCase();
}
