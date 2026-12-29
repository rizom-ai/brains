import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { and, eq, type SQL } from "drizzle-orm";
import type { AuthRuntimeWriter, AuthTransaction } from "./runtime-db";
import { setupTokens } from "./runtime-schema";
import { inStates, timedStates, type StoredStates } from "./stored-state";

export type SetupTokenState = "active" | "expired" | "consumed";

/** A single-use link that lets one person set up how they sign in. */
export const setupTokenMachine: StateMachine<
  SetupTokenState,
  "expire" | "consume"
> = defineStateMachine({
  name: "setup token",
  initial: ["active"],
  states: ["active", "expired", "consumed"],
  steps: {
    expire: { from: ["active"], to: "expired" },
    /** Used, replaced by a newer one, or taken back. */
    consume: { from: ["active", "expired"], to: "consumed" },
  },
});

export const PASSKEY_SETUP_PURPOSE = "passkey_setup";

const { ended: consumed, ...open } = timedStates({
  endedAt: setupTokens.consumedAt,
  expiresAt: setupTokens.expiresAt,
});
const storedSetupTokens: StoredStates<SetupTokenState> = { ...open, consumed };

/** Whether a setup token still works, as a condition on its row. */
export function isActiveSetupToken(nowSeconds: number): SQL {
  return inStates(storedSetupTokens, ["active"], nowSeconds);
}

/** Uses up the setup tokens that match, and names those it used up. */
export function consumeSetupTokens(
  writer: AuthRuntimeWriter,
  which: SQL,
  nowSeconds: number,
): Promise<{ tokenHash: string }[]> {
  return writer
    .update(setupTokens)
    .set({ consumedAt: nowSeconds })
    .where(
      and(
        which,
        inStates(
          storedSetupTokens,
          setupTokenMachine.steps.consume.from,
          nowSeconds,
        ),
      ),
    )
    .returning({ tokenHash: setupTokens.tokenHash });
}

/** Issues a person's setup token in place of any they had. */
export async function issueUserSetupToken(
  tx: AuthTransaction,
  token: {
    tokenHash: string;
    targetUserId: string;
    deliveryClaimId: string | null;
    expiresAt: number;
  },
  nowSeconds: number,
): Promise<void> {
  await consumeSetupTokens(
    tx,
    eq(setupTokens.targetUserId, token.targetUserId),
    nowSeconds,
  );
  await tx.insert(setupTokens).values({
    ...token,
    purpose: PASSKEY_SETUP_PURPOSE,
    consumedAt: null,
    deliveryKeyHash: null,
    createdAt: nowSeconds,
  });
}
