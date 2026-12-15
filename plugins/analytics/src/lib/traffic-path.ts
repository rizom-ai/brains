/** A 256-bit link key grants access, not a useful page name. Group such
 * links by route before capture and when reading older snapshot paths. */
export function trafficPath(path: string): string {
  return path.replace(/[a-f0-9]{64}/gi, "[private]");
}
