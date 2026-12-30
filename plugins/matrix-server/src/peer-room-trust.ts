import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import type { PeerRooms } from "./peer-rooms";

export interface PeerRoomTrustDeps {
  /** None until the homeserver's configuration is written. */
  rooms(): Promise<
    Pick<PeerRooms, "trusted" | "revoked" | "admitted"> | undefined
  >;
  /** The peers the brain trusts now. */
  trusted(): Promise<string[]>;
  /** Take back what a peer's team was invited to and did not answer. */
  withdraw(domain: string): Promise<void>;
  logger: { warn(message: string, context?: Record<string, unknown>): void };
}

/**
 * Keeps the rooms for peers in step with whom the brain trusts. A peer that
 * is not trusted any more is removed at once when the brain hears of it, and
 * in rounds for as long as that did not get through. Which rooms are open to
 * a peer is read from the homeserver, so a removal that a stop interrupted
 * is made after the restart.
 */
export class PeerRoomTrust {
  private readonly deps: PeerRoomTrustDeps;
  private readonly turns = new KeyedSerialQueue();
  /** The peers that may be in the room kept for them. */
  private readonly open = new Set<string>();
  /** Whether the rooms the homeserver has open were read. */
  private isRead = false;

  constructor(deps: PeerRoomTrustDeps) {
    this.deps = deps;
  }

  /** The brain trusts a peer from now on, or no longer does. */
  async changed(domain: string, isTrusted: boolean): Promise<void> {
    this.open.add(domain);
    try {
      await this.turns.run(domain, async () => {
        const rooms = await this.deps.rooms();
        await (isTrusted ? rooms?.trusted(domain) : this.remove(domain));
      });
    } catch (error) {
      this.deps.logger.warn("Could not update the peer's Matrix room", {
        error,
        domain,
        trusted: isTrusted,
      });
    }
  }

  /** Remove the peers that are not trusted any more and may still be in. */
  async round(): Promise<void> {
    const { logger } = this.deps;
    try {
      const rooms = await this.deps.rooms();
      if (!rooms) return;
      if (!this.isRead) {
        for (const domain of await rooms.admitted()) this.open.add(domain);
        this.isRead = true;
      }
      const trusted = await this.deps.trusted();
      const leaving = [...this.open].filter((one) => !trusted.includes(one));
      await Promise.all(
        leaving.map((domain) =>
          this.turns
            .run(domain, async () => {
              // Trusted again by its turn, or removed in the turn before.
              if (!this.open.has(domain)) return;
              if ((await this.deps.trusted()).includes(domain)) return;
              await this.remove(domain);
            })
            .catch((error: unknown) =>
              logger.warn(
                "A peer this brain no longer trusts may still be in its Matrix room; trying again",
                { error, domain },
              ),
            ),
        ),
      );
    } catch (error) {
      logger.warn("Could not look through the peers' Matrix rooms", { error });
    }
  }

  /** Both are done though one fails; it is over once neither does. */
  private async remove(domain: string): Promise<void> {
    const rooms = await this.deps.rooms();
    const steps = await Promise.allSettled([
      rooms?.revoked(domain),
      this.deps.withdraw(domain),
    ]);
    for (const step of steps) {
      if (step.status === "rejected") throw step.reason;
    }
    this.open.delete(domain);
  }
}
