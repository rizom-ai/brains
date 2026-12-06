/**
 * The slices of matrix-js-sdk's verification objects the brain uses. A
 * request's verifier appears once the other device starts the emoji
 * comparison; matrix-js-sdk does not announce it then, so the brain polls.
 */
export interface SasLike {
  sas: { emoji?: [string, string][] | undefined };
  confirm(): Promise<void>;
  mismatch(): void;
  cancel(): void;
}

export interface VerifierLike {
  on(event: "show_sas", handler: (sas: SasLike) => void): void;
  verify(): Promise<void>;
}

export interface VerificationRequestLike {
  readonly isSelfVerification: boolean;
  readonly otherDeviceId?: string | undefined;
  readonly verifier?: VerifierLike | undefined;
  accept(): Promise<void>;
  cancel(): Promise<void>;
}

/** A new device of the person's, waiting for them to compare emoji. */
export interface PendingApproval {
  id: string;
  deviceId: string;
  emoji: { symbol: string; name: string }[];
  receivedAt: number;
}

interface Entry extends PendingApproval {
  userId: string;
  sas: SasLike;
  request: VerificationRequestLike;
}

export interface DeviceApprovalsDeps {
  /** How often to look for the verifier after accepting. */
  pollMs: number;
  /** How long a request may wait for the person before it is cancelled. */
  timeoutMs: number;
  now(): number;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
}

/**
 * Verification of a person's new devices by the brain's device on their
 * account. The brain accepts a request from one of the person's own devices
 * and, once the device starts the emoji comparison, holds it until the
 * person confirms in the brain that the emoji match, or that they do not.
 */
export class DeviceApprovals {
  private readonly deps: DeviceApprovalsDeps;
  private readonly entries = new Map<string, Entry>();

  constructor(deps: DeviceApprovalsDeps) {
    this.deps = deps;
  }

  /** A request arrived at the brain's device on this person's account. */
  received(userId: string, request: VerificationRequestLike): void {
    // Only the person's own devices; other people verify each other themselves.
    if (!request.isSelfVerification) return;
    void this.follow(userId, request).catch((error: unknown) => {
      this.deps.logger.warn("A device verification did not complete", {
        error,
        userId,
      });
    });
  }

  /** The person's approval waiting for them, if any. */
  pending(userId: string): PendingApproval | undefined {
    this.expire();
    const entry = [...this.entries.values()].find(
      (candidate) => candidate.userId === userId,
    );
    return entry
      ? {
          id: entry.id,
          deviceId: entry.deviceId,
          emoji: entry.emoji,
          receivedAt: entry.receivedAt,
        }
      : undefined;
  }

  /** The person says the emoji match: finish verifying their device. */
  async confirm(userId: string, id: string): Promise<void> {
    const entry = this.take(userId, id);
    await entry.sas.confirm();
    this.deps.logger.info("Approved a person's new Matrix device", {
      userId,
      deviceId: entry.deviceId,
    });
  }

  /** The person says the emoji differ: refuse the device. */
  async decline(userId: string, id: string): Promise<void> {
    this.take(userId, id).sas.mismatch();
  }

  private take(userId: string, id: string): Entry {
    this.expire();
    const entry = this.entries.get(id);
    if (entry?.userId !== userId) {
      throw new Error("No such device approval");
    }
    this.entries.delete(id);
    return entry;
  }

  private expire(): void {
    const cutoff = this.deps.now() - this.deps.timeoutMs;
    for (const [id, entry] of this.entries) {
      if (entry.receivedAt > cutoff) continue;
      this.entries.delete(id);
      entry.sas.cancel();
      void entry.request.cancel().catch(() => undefined);
    }
  }

  private async follow(
    userId: string,
    request: VerificationRequestLike,
  ): Promise<void> {
    await request.accept();
    const verifier = await this.verifierOf(request);
    verifier.on("show_sas", (sas) => {
      const id = crypto.randomUUID();
      this.entries.set(id, {
        id,
        userId,
        deviceId: request.otherDeviceId ?? "unknown device",
        emoji: (sas.sas.emoji ?? []).map(([symbol, name]) => ({
          symbol,
          name,
        })),
        receivedAt: this.deps.now(),
        sas,
        request,
      });
    });
    await verifier.verify();
  }

  /** Wait for the other device to start the comparison, within the timeout. */
  private verifierOf(request: VerificationRequestLike): Promise<VerifierLike> {
    const started = this.deps.now();
    return new Promise((resolve, reject) => {
      const timer = setInterval(() => {
        if (request.verifier) {
          clearInterval(timer);
          resolve(request.verifier);
        } else if (this.deps.now() - started > this.deps.timeoutMs) {
          clearInterval(timer);
          void request.cancel().catch(() => undefined);
          reject(new Error("The device never started the comparison"));
        }
      }, this.deps.pollMs);
      timer.unref();
    });
  }
}
