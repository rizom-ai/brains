import { createHash } from "node:crypto";
import type { PublishAttemptInfo } from "@brains/contracts";

const DIGITS = "234567abcdefghijklmnopqrstuvwxyz";
const TID_LENGTH = 13;

/**
 * The record key of a post: a TID, as Bluesky's posts have, made from when
 * the publish was first tried and its name. It is the same each time that
 * publish is tried, so a repository can hold it once and be asked for it.
 */
export function blueskyRecordKey({
  key,
  firstTriedAt,
}: Pick<PublishAttemptInfo, "key" | "firstTriedAt">): string {
  const named = createHash("sha256").update(key).digest().readUInt32BE(0);
  const microseconds = BigInt(Date.parse(firstTriedAt) * 1000 + (named % 1000));
  // 53 bits of time and 10 that set writers of the same moment apart.
  const tid = (microseconds << 10n) | BigInt(named >>> 22);
  return Array.from({ length: TID_LENGTH }, (_, place) =>
    DIGITS.charAt(Number((tid >> BigInt(5 * (TID_LENGTH - 1 - place))) & 31n)),
  ).join("");
}
