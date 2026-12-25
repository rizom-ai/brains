type Visibility = "public" | "shared" | "restricted";

/**
 * Who may read a thread: nobody who may not read its entry, and never the
 * public. People of the brain comment on a public entry among themselves.
 */
export function threadVisibility(
  entry: Visibility,
): Exclude<Visibility, "public"> {
  return entry === "restricted" ? "restricted" : "shared";
}
