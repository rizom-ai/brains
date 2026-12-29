import { z } from "@brains/utils/zod";
import type { StoredValue } from "./stored-value";

/**
 * A claim on something that one brain at a time may do. During a deploy two
 * brains run, and what they share is only what they store.
 */
export const claimSchema: z.ZodObject<{
  id: z.ZodString;
  since: z.ZodNumber;
}> = z.object({ id: z.string(), since: z.number() });
export type Claim = z.output<typeof claimSchema>;

export type ClaimStore = StoredValue<Claim>;

/** How long a claim holds before the brain that made it counts as stopped. */
const CLAIM_MS = 60_000;

/** The id of the claim, or undefined while someone else has it. */
export async function takeClaim(
  store: ClaimStore,
  now: () => number,
): Promise<string | undefined> {
  const held = await store.get();
  if (held && now() - held.since < CLAIM_MS) return undefined;
  const id = crypto.randomUUID();
  return (await store.swap(held, { id, since: now() })) ? id : undefined;
}

/** Whether the claim is still this one; it then holds from now on anew. */
export async function renewClaim(
  store: ClaimStore,
  id: string,
  now: () => number,
): Promise<boolean> {
  const held = await store.get();
  return held?.id === id && store.swap(held, { id, since: now() });
}

/** Let whoever comes next have it, unless someone took it over already. */
export async function releaseClaim(
  store: ClaimStore,
  id: string,
): Promise<void> {
  const held = await store.get();
  if (held?.id === id) await store.swap(held, { id, since: 0 });
}
