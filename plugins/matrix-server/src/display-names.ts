import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

const displayNameSchema = z.object({ displayname: z.string().optional() });

/** What Tuwunel puts after a new account's name unless told otherwise. */
const ADDED_SUFFIX = " 💕";

/** Someone else's name, without what their homeserver added to it. */
export const withoutHearts = (name: string): string =>
  name.endsWith(ADDED_SUFFIX) ? name.slice(0, -ADDED_SUFFIX.length) : name;

/**
 * Give a Matrix account the display name `name` returns for the one it shows
 * now. Nothing is written when that is the same name, or none.
 */
export async function nameAccount(input: {
  request: BotSession["request"];
  userId: string;
  name: (shown: string | undefined) => string | undefined;
}): Promise<void> {
  const path = `/profile/${encodeURIComponent(input.userId)}/displayname`;
  // An account that never had a name answers 404.
  const shown = displayNameSchema.parse(
    (await input.request("GET", path, undefined, [404])) ?? {},
  ).displayname;
  const name = input.name(shown);
  if (!name || name === shown) return;
  await input.request("PUT", path, { displayname: name });
}

/**
 * The name without the hearts the homeserver added when it made the account,
 * or undefined for any other name: one the person chose stays as it is.
 */
export function withoutAddedSuffix(
  shown: string | undefined,
  assigned: readonly string[],
): string | undefined {
  return assigned.find((name) => shown === `${name}${ADDED_SUFFIX}`);
}
