import {
  Sas,
  UserId,
  VerificationMethod,
  type VerificationRequest,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { CryptoMachine } from "./crypto-machine";
import type { PendingApproval } from "./protocol";

interface Following {
  id: string;
  request: VerificationRequest;
  startedAt: number;
  sasAccepted: boolean;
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
      this.following.set(request.flowId, {
        id: crypto.randomUUID(),
        request,
        startedAt: Date.now(),
        sasAccepted: false,
      });
      await this.send(request.acceptWithMethods([VerificationMethod.SasV1]));
    }
    for (const [flowId, entry] of this.following) {
      if (entry.request.isDone() || entry.request.isCancelled()) {
        this.following.delete(flowId);
      } else if (expired(entry)) {
        this.following.delete(flowId);
        await this.send(entry.request.cancel());
      } else if (!entry.sasAccepted) {
        const sas = comparisonOf(entry);
        if (!sas) continue;
        entry.sasAccepted = true;
        await this.send(sas.accept());
      }
    }
  }

  /** The device waiting for the person's answer, if one is. */
  pending(): PendingApproval | undefined {
    return [...this.following.values()].flatMap((entry) => {
      const sas = comparisonOf(entry);
      const emoji = sas?.emoji();
      if (!sas || !emoji || expired(entry)) return [];
      if (sas.haveWeConfirmed() || sas.isCancelled()) return [];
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
      for (const request of requests) await this.machine.send(request);
      await this.machine.sendOutgoing();
    } else {
      await this.send(sas.cancelWithCode("m.mismatched_sas"));
    }
    return true;
  }

  private async send(
    request: Parameters<CryptoMachine["send"]>[0] | undefined,
  ): Promise<void> {
    if (request) await this.machine.send(request);
  }
}

function expired({ startedAt }: Following): boolean {
  return Date.now() - startedAt > APPROVAL_LIMIT_MS;
}

function comparisonOf({ request }: Following): Sas | undefined {
  const verification = request.getVerification();
  return verification instanceof Sas ? verification : undefined;
}
