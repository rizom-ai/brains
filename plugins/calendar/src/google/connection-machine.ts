import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";

type ConnectedAccountSchema = z.ZodObject<{
  userId: z.ZodString;
  clientId: z.ZodString;
  connectionId: z.ZodOptional<z.ZodString>;
  revoked: z.ZodOptional<z.ZodBoolean>;
}>;
/**
 * Who connected, so a refresh finds their token with no one signed in, and
 * the app Google issued it for. Each consent has a `connectionId` of its own,
 * which tells a connection from the one that replaced it. `revoked` once
 * Google stops honoring it.
 */
export const connectedAccountSchema: ConnectedAccountSchema = z.object({
  userId: z.string().min(1),
  clientId: z.string().min(1),
  connectionId: z.string().optional(),
  revoked: z.boolean().optional(),
});
export type ConnectedAccount = z.output<ConnectedAccountSchema>;

export type GoogleConnectionState = "disconnected" | "connected" | "revoked";

/** The Anchor's connection to their Google Calendar, as it is stored. */
export const googleConnectionMachine: StateMachine<
  GoogleConnectionState,
  "connect" | "revoke" | "disconnect"
> = defineStateMachine({
  name: "Google Calendar connection",
  initial: ["disconnected"],
  states: ["disconnected", "connected", "revoked"],
  steps: {
    /** The Anchor consented, for the first time or again. */
    connect: {
      from: ["disconnected", "connected", "revoked"],
      to: "connected",
    },
    /** Google stopped honoring it. */
    revoke: { from: ["connected"], to: "revoked" },
    disconnect: { from: ["connected", "revoked"], to: "disconnected" },
  },
});

export function googleConnectionState(
  account: ConnectedAccount | null,
): GoogleConnectionState {
  if (!account) return "disconnected";
  return account.revoked ? "revoked" : "connected";
}

/** Whether `account` is still the connection `started`, not one made since. */
export function isSameConnection(
  account: ConnectedAccount,
  started: ConnectedAccount,
): boolean {
  return (
    account.userId === started.userId &&
    account.clientId === started.clientId &&
    account.connectionId === started.connectionId
  );
}
