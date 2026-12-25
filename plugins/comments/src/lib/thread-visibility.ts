import type { CommentFields } from "../entity/schema";

type Visibility = "public" | "shared" | "restricted";

/**
 * Who may read a thread: nobody who may not read its entry, and never the
 * public. People of the brain comment on a public entry among themselves.
 * What is proposed to some people only is restricted, so no read of plain
 * records gives it to the rest of the team; this package shows it to them.
 */
export function threadVisibility(
  entry: Visibility,
  { proposedFor }: Pick<CommentFields, "proposedFor">,
): Exclude<Visibility, "public"> {
  return entry === "restricted" || proposedFor ? "restricted" : "shared";
}
