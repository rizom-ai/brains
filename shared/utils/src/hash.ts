import { createHash } from "node:crypto";
import { isRecord } from "./is-record";

/** Stable SHA-256 encoding for persisted lookup keys and content hashes. */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Stable URL-safe SHA-256 encoding for persisted token and secret hashes. */
export function sha256Base64Url(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

/**
 * Compute SHA256 hash of content
 * Used for change detection in entities
 */
export function computeContentHash(content: string): string {
  return sha256Hex(content);
}

function toStableJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === undefined ? null : toStableJsonValue(item),
    );
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, toStableJsonValue(item)]),
    );
  }
  return value;
}

/**
 * JSON with object keys in a fixed order, so equal values serialize equally
 * whatever order their keys were written in. Persisted entity revisions are
 * derived from it: never change its output.
 */
export function stableJson(value: unknown): string {
  return JSON.stringify(toStableJsonValue(value));
}

/** SHA-256 of a value's stable JSON: a digest that ignores key order. */
export function digestJson(value: unknown): string {
  return sha256Hex(stableJson(value));
}
