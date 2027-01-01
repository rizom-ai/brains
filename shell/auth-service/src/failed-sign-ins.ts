import type {
  AppendAuthAuditEventInput,
  AuthAuditEvent,
} from "@brains/contracts";
import { peerNetwork } from "@brains/utils/network";
import { AttemptLimiter, type AttemptLimits } from "./attempt-limiter";
import type { AuthAuditStore } from "./audit-store";

/** What is counted at all; past it a failure leaves nothing behind. */
const COUNTED: AttemptLimits = {
  perSource: 30,
  overall: 1_000,
  windowSeconds: 10 * 60,
};
/** What gets a line of its own in the access log; the rest share one. */
const WRITTEN_OUT: AttemptLimits = {
  perSource: 5,
  overall: 20,
  windowSeconds: 24 * 60 * 60,
};
/** What a refused failure is told to wait. */
export const FAILED_SIGN_IN_RETRY_AFTER_SECONDS: number = COUNTED.windowSeconds;
const UNKNOWN_NETWORK = "unknown";

/** The line a day's further failures of one kind share. */
interface SharedLine {
  until: number;
  event: Promise<AuthAuditEvent>;
}

/**
 * Failed sign-ins, which anybody can make, in the access log. Only failures
 * are counted, and only once they have failed: a passkey that is right is let
 * in whatever a stranger did before, on any network. So no limit here can
 * keep a person out of their own brain.
 */
export class FailedSignIns {
  private readonly auditStore: () => Pick<
    AuthAuditStore,
    "append" | "countAgain"
  >;
  private readonly now: () => number;
  private readonly counted: AttemptLimiter;
  private readonly writtenOut: AttemptLimiter;
  private readonly shared = new Map<string, SharedLine>();

  constructor(
    auditStore: () => Pick<AuthAuditStore, "append" | "countAgain">,
    now: () => number = Date.now,
  ) {
    this.auditStore = auditStore;
    this.now = now;
    this.counted = new AttemptLimiter(COUNTED, now);
    this.writtenOut = new AttemptLimiter(WRITTEN_OUT, now);
  }

  /** Counts a failure by the visitor at the address the host resolved; false, and nothing is written, past the limits. */
  async record(
    failure: AppendAuthAuditEventInput,
    visitorAddress: string | undefined,
  ): Promise<boolean> {
    const network = peerNetwork(visitorAddress) ?? UNKNOWN_NETWORK;
    if (!this.counted.admit(network)) return false;
    if (this.writtenOut.admit(network)) await this.auditStore().append(failure);
    else await this.share(failure.action);
    return true;
  }

  private async share(action: string): Promise<void> {
    const now = this.now();
    const line = this.shared.get(action);
    if (line && line.until > now) {
      await this.auditStore().countAgain((await line.event).id);
      return;
    }
    const event = this.auditStore().append({ action, metadata: { count: 1 } });
    this.shared.set(action, {
      until: now + WRITTEN_OUT.windowSeconds * 1000,
      event,
    });
    // Not written, so the next failure starts the line.
    event.catch(() => this.shared.delete(action));
    await event;
  }
}
