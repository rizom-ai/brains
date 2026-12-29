import {
  Sas,
  UserId,
  VerificationMethod,
  type VerificationRequest,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { CryptoMachine, CryptoRequest } from "./crypto-machine";
import { HomeserverError } from "./homeserver-api";
import type { PendingApproval } from "./protocol";

/**
 * How far the brain's device is with another that asks to be verified. The
 * library knows how far the two devices are with each other; whichever way
 * that ends, the brain stops following it.
 */
export type VerificationState =
  "requested" | "accepted" | "comparing" | "answered";

export const verificationMachine: StateMachine<
  VerificationState,
  "accept" | "compare" | "answer"
> = defineStateMachine({
  name: "device verification",
  initial: ["requested"],
  states: ["requested", "accepted", "comparing", "answered"],
  steps: {
    accept: { from: ["requested"], to: "accepted" },
    /** Both sides come to the emoji that the person compares. */
    compare: { from: ["accepted"], to: "comparing" },
    answer: { from: ["comparing"], to: "answered" },
  },
});

interface Following {
  id: string;
  request: VerificationRequest;
  startedAt: number;
  state: VerificationState;
  /** What the other device has yet to be told; the library says it once. */
  unsent: CryptoRequest[];
}

/** How long a new device waits for the person. */
const APPROVAL_LIMIT_MS = 5 * 60_000;

/**
 * Verification of a person's new devices by the brain's device on their
 * account. It accepts a request from one of the person's own devices, and
 * holds the emoji both sides came to until the person says whether they match.
 */
export class DeviceVerifications {
  private readonly machine: CryptoMachine;
  private readonly following = new Map<string, Following>();

  constructor(machine: CryptoMachine) {
    this.machine = machine;
  }

  /** Whether a device is being verified, so it must be followed. */
  get active(): boolean {
    return this.following.size > 0;
  }

  /** Go on with each request; run after a sync that may have moved one. */
  async advance(): Promise<void> {
    // Only the person's own devices; other people verify each other themselves.
    const requests = await this.machine.call((machine) =>
      machine.getVerificationRequests(new UserId(this.machine.matrixUserId)),
    );
    for (const request of requests) {
      if (this.following.has(request.flowId) || request.weStarted()) continue;
      const entry: Following = {
        id: crypto.randomUUID(),
        request,
        startedAt: Date.now(),
        state: "requested",
        unsent: [],
      };
      this.following.set(request.flowId, entry);
      await this.move(
        entry,
        "accept",
        request.acceptWithMethods([VerificationMethod.SasV1]),
      );
    }
    for (const [flowId, entry] of this.following) {
      if (!expired(entry)) await this.sendAll(entry);
      if (entry.request.isDone() || entry.request.isCancelled()) {
        this.following.delete(flowId);
      } else if (expired(entry)) {
        this.following.delete(flowId);
        const cancel = entry.request.cancel();
        if (cancel) await this.machine.send(cancel);
      } else if (verificationMachine.can(entry.state, "compare")) {
        const sas = comparisonOf(entry);
        if (sas) await this.move(entry, "compare", sas.accept());
      }
    }
  }

  /** The device waiting for the person's answer, if one is. */
  pending(): PendingApproval | undefined {
    return [...this.following.values()].flatMap((entry) => {
      if (!verificationMachine.can(entry.state, "answer")) return [];
      const sas = comparisonOf(entry);
      const emoji = sas?.emoji();
      if (!sas || !emoji || expired(entry) || sas.isCancelled()) return [];
      return [
        {
          id: entry.id,
          deviceId: sas.otherDeviceId.toString(),
          emoji: emoji.map(({ symbol, description }) => ({
            symbol,
            name: description,
          })),
        },
      ];
    })[0];
  }

  /** The person's answer; false when nothing waits for one any more. */
  async answer(id: string, matches: boolean): Promise<boolean> {
    const entry = [...this.following.values()].find(
      (candidate) => candidate.id === id,
    );
    const sas = entry && comparisonOf(entry);
    if (!sas || this.pending()?.id !== id) return false;
    if (matches) {
      const requests = await this.machine.call(() => sas.confirm());
      await this.move(entry, "answer", ...requests);
      await this.machine.sendOutgoing();
    } else {
      await this.move(entry, "answer", sas.cancelWithCode("m.mismatched_sas"));
    }
    return true;
  }

  /** Go a step on, and tell the other device. */
  private async move(
    entry: Following,
    step: "accept" | "compare" | "answer",
    ...requests: (CryptoRequest | undefined)[]
  ): Promise<void> {
    entry.state = verificationMachine.take(entry.state, step);
    entry.unsent.push(...requests.filter((one) => one !== undefined));
    await this.sendAll(entry);
  }

  /**
   * In order; what did not arrive is sent again after the next sync. What the
   * homeserver refuses for good is not, so the time there is runs out.
   */
  private async sendAll(entry: Following): Promise<void> {
    const [first] = entry.unsent;
    if (!first) return;
    try {
      await this.machine.send(first);
    } catch (error) {
      if (error instanceof HomeserverError && error.isFinal) entry.unsent = [];
      throw error;
    }
    entry.unsent = entry.unsent.filter((one) => one !== first);
    await this.sendAll(entry);
  }
}

function expired({ startedAt }: Following): boolean {
  return Date.now() - startedAt > APPROVAL_LIMIT_MS;
}

function comparisonOf({ request }: Following): Sas | undefined {
  const verification = request.getVerification();
  return verification instanceof Sas ? verification : undefined;
}
