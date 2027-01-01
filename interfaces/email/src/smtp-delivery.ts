import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import { digestJson, sha256Hex } from "@brains/utils/hash";
import { defineStateMachine } from "@brains/utils/state-machine";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import {
  sendWithSmtp,
  type SmtpMessage,
  type SmtpSendResult,
  type SmtpTransport,
} from "./smtp";

// Match the email retry horizon used by form alerts. Keep only hashes, never
// mail, recipients, caller keys or relay responses. Each write prunes its own
// shard, so even a busy brain need not read the whole day's deliveries.
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PER_SHARD = 256;
const receipts = z.record(
  z.string(),
  z.object({
    digest: z.string(),
    expiresAt: z.number(),
    status: z.enum(["held", "sent"]),
  }),
);

const delivery = defineStateMachine({
  name: "SMTP delivery",
  initial: ["held"],
  states: ["held", "sent"],
  steps: { acknowledge: { from: ["held"], to: "sent" } },
});

interface Relay {
  runtime: Pick<InterfaceRuntime, "classRuntimeState" | "logger">;
  open(): SmtpTransport;
  retryDelayMs: number;
  now(): number;
}

/** One connection per message: a held connection could outlive the relay. */
async function send(
  relay: Relay,
  message: SmtpMessage,
): Promise<SmtpSendResult> {
  let transport: SmtpTransport;
  try {
    transport = relay.open();
  } catch {
    // Construction failed before the message was handed to the relay.
    return { status: "failed", code: "smtp_unavailable" };
  }
  try {
    return await sendWithSmtp(transport, message, relay.retryDelayMs);
  } finally {
    try {
      transport.close();
    } catch {
      // Closing the connection cannot undo the relay's answer.
      relay.runtime.logger.warn("Could not close the SMTP connection");
    }
  }
}

/** SMTP has no recipient-side key. Reserve locally *before* contacting the
 * relay, including across workers. A crash or lost reply leaves the hold in
 * place; only a definite refusal makes a new send safe. */
export async function sendSmtpOnce(
  relay: Relay,
  idempotencyKey: string,
  message: SmtpMessage,
): Promise<SmtpSendResult> {
  const { runtime } = relay;
  const now = relay.now();
  const store = runtime.classRuntimeState.scoped({
    namespace: "email.smtp.receipts.v1",
    schema: receipts,
  });
  const key = sha256Hex(idempotencyKey);
  const shard = key.slice(0, 2);
  const digest = digestJson(message);
  const hold = { digest, expiresAt: now + DAY_MS, status: "held" } as const;
  const uncertain = {
    status: "failed",
    code: "smtp_delivery_unconfirmed",
  } as const;
  if (!(await store.setIfNotExists(shard, { [key]: hold }))) {
    const claim = await writeStored(store, shard, (current) => {
      const prior = current[key];
      if (prior && prior.expiresAt > now) return undefined;
      const live = Object.entries(current).filter(
        ([, entry]) => entry.expiresAt > now,
      );
      if (live.length >= MAX_PER_SHARD) return undefined;
      return { ...Object.fromEntries(live), [key]: hold };
    });
    if (claim.outcome !== "written") {
      const entry = claim.outcome === "dropped" ? claim.value[key] : undefined;
      if (!entry || entry.expiresAt <= now)
        return { status: "failed", code: "smtp_receipts_unavailable" };
      if (entry.digest !== digest)
        return { status: "failed", code: "smtp_idempotency_conflict" };
      return entry.status === "sent" ? { status: "sent" } : uncertain;
    }
  }

  const result = await send(relay, message);
  if (result.status === "failed" && result.code === uncertain.code)
    return result;
  try {
    await writeStored(store, shard, (current) => {
      const entry = current[key];
      if (
        entry?.expiresAt !== hold.expiresAt ||
        entry.digest !== digest ||
        entry.status !== "held"
      )
        return undefined;
      const { [key]: _held, ...others } = current;
      if (result.status === "failed") return others;
      return {
        ...others,
        [key]: { ...entry, status: delivery.take(entry.status, "acknowledge") },
      };
    });
  } catch {
    // Do not turn a confirmed delivery into a refusal. A retained hold still
    // protects against a second send, even if the acknowledgement was lost.
    runtime.logger.warn("Could not settle the SMTP delivery receipt");
  }
  return result;
}
