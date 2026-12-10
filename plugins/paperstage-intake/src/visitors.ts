import { isPrivatePeer, peerNetwork } from "@brains/forms";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";

/** How many asks one network may make in an hour, and the brain in a day. */
export interface VisitorLimits {
  readonly networkPerHour: number;
  readonly brainPerDay: number;
}

const HOUR = 3_600_000;
const DAY = 86_400_000;

const ledgerSchema = z.object({
  revision: z.number().int(),
  hourStart: z.number(),
  dayStart: z.number(),
  day: z.number().int(),
  networks: z.record(z.string(), z.number().int()),
});
type Ledger = z.output<typeof ledgerSchema>;

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

/** A JSON answer no cache keeps. */
export const answer = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

/**
 * A count of what visitors ask for that costs the brain money: every ask
 * is counted against its network's hour and the brain's day, atomically,
 * before it is queued.
 */
export class VisitorLedger {
  private readonly ledger: IRuntimeStateStore<Ledger, Ledger>;
  private readonly limits: VisitorLimits;
  private readonly now: () => number;

  constructor(
    state: IRuntimeStateNamespace,
    namespace: string,
    limits: VisitorLimits,
    now: () => number,
  ) {
    this.ledger = state.scoped({ namespace, schema: ledgerSchema });
    this.limits = limits;
    this.now = now;
  }

  /** Count one ask from `network`, if its hour and the brain's day allow. */
  async admit(
    network: string,
    attempts = 8,
  ): Promise<"allowed" | "rate-limited" | "busy"> {
    if (attempts === 0) return "busy";
    const now = this.now();
    const current = await this.ledger.get("ledger");
    const fresh: Ledger = {
      revision: 0,
      hourStart: now,
      dayStart: now,
      day: 0,
      networks: {},
    };
    const base = current ?? fresh;
    const hourly = now - base.hourStart >= HOUR;
    const daily = now - base.dayStart >= DAY;
    const key = sha256Hex(network);
    const networks = hourly ? {} : base.networks;
    const day = daily ? 0 : base.day;
    const used = networks[key] ?? 0;
    if (used >= this.limits.networkPerHour || day >= this.limits.brainPerDay)
      return "rate-limited";
    const next: Ledger = {
      revision: base.revision + 1,
      hourStart: hourly ? now : base.hourStart,
      dayStart: daily ? now : base.dayStart,
      day: day + 1,
      networks: { ...networks, [key]: used + 1 },
    };
    const written = current
      ? await this.ledger.compareAndSet("ledger", current, next)
      : await this.ledger.setIfNotExists("ledger", next);
    return written ? "allowed" : this.admit(network, attempts - 1);
  }
}

/**
 * The visitor's network, for a POST from the brain's own page at `path`;
 * or the answer that refuses it: another path, another site's page, or a
 * peer with no network.
 */
export function visitorNetwork(
  request: Request,
  peer: string | undefined,
  path: string,
): string | Response {
  const url = visitorUrl(request, peer);
  if (url.pathname !== path) return answer(404, { error: "not-found" });
  if (
    request.headers.get("origin") !== url.origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return answer(403, { error: "denied" });
  return (
    peerNetwork(visitorAddress(request, peer)) ??
    answer(403, { error: "denied" })
  );
}

/**
 * The URL the visitor used. The brain's own proxy, a private peer, forwards
 * https as plain http and says so; nothing is taken from a public peer.
 */
function visitorUrl(request: Request, peer: string | undefined): URL {
  const url = new URL(request.url);
  if (
    url.protocol === "http:" &&
    isPrivatePeer(peer) &&
    request.headers.get("x-forwarded-proto")?.trim().toLowerCase() === "https"
  )
    url.protocol = "https:";
  return url;
}

/**
 * Whose ask it is: behind the brain's own proxy, the address Cloudflare saw
 * the visitor connect from; else the socket's. A forged header only moves
 * an ask to another network's hour: the brain's day still holds.
 */
function visitorAddress(
  request: Request,
  peer: string | undefined,
): string | undefined {
  const forwarded = request.headers.get("cf-connecting-ip")?.trim();
  return isPrivatePeer(peer) && forwarded ? forwarded : peer;
}
