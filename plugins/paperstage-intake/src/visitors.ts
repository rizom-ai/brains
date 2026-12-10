import { isPrivatePeer, peerNetwork } from "@brains/forms";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { PaidCall, SpendBudget } from "./spend";

/** How many asks one asker (a network, a showing) may make in an hour, and
 * the brain in its window (a day, an hour). */
export interface VisitorLimits {
  readonly perAskerPerHour: number;
  readonly brainPerWindow: number;
  readonly brainWindowMs: number;
}

export const HOUR = 3_600_000;
export const DAY = 86_400_000;

const ledgerSchema = z.object({
  revision: z.number().int(),
  hourStart: z.number(),
  windowStart: z.number(),
  inWindow: z.number().int(),
  askers: z.record(z.string(), z.number().int()),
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
 * is counted against its asker's hour and the brain's window, atomically,
 * before it is queued, in the brain's runtime state, so a restart remembers
 * it and every process shares it. With a budget, the ask is charged to the
 * brain's day too, and refused once the day's spend is used.
 */
export class VisitorLedger {
  private readonly ledger: IRuntimeStateStore<Ledger, Ledger>;
  private readonly limits: VisitorLimits;
  private readonly now: () => number;
  private readonly budget: SpendBudget | undefined;

  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    namespace: string,
    limits: VisitorLimits,
    now: () => number,
    budget?: SpendBudget,
  ) {
    this.ledger = state.scoped({ namespace, schema: ledgerSchema });
    this.limits = limits;
    this.now = now;
    this.budget = budget;
  }

  /**
   * Count one ask from `asker`, if its hour, the brain's window and, for a
   * paid `call`, the brain's day's spend allow: "spent" once it does not.
   */
  async admit(
    asker: string,
    call?: PaidCall,
  ): Promise<"allowed" | "rate-limited" | "spent" | "busy"> {
    const budget = call === undefined ? undefined : this.budget;
    // The brain's day is spent: said apart, as it lasts till tomorrow.
    if (budget && call && !(await budget.has(call))) return "spent";
    const counted = await this.count(asker);
    if (counted !== "allowed" || !budget || !call) return counted;
    // A call that lost the day's last room to another stays refused: it
    // was counted, and the brain spends nothing on it.
    const charged = await budget.charge(call);
    return charged === "allowed"
      ? "allowed"
      : charged === "over"
        ? "spent"
        : "busy";
  }

  private async count(
    asker: string,
    attempts = 8,
  ): Promise<"allowed" | "rate-limited" | "busy"> {
    if (attempts === 0) return "busy";
    const now = this.now();
    const current = await this.ledger.get("ledger");
    const fresh: Ledger = {
      revision: 0,
      hourStart: now,
      windowStart: now,
      inWindow: 0,
      askers: {},
    };
    const base = current ?? fresh;
    const hourly = now - base.hourStart >= HOUR;
    const renewed = now - base.windowStart >= this.limits.brainWindowMs;
    const key = sha256Hex(asker);
    const askers = hourly ? {} : base.askers;
    const inWindow = renewed ? 0 : base.inWindow;
    const used = askers[key] ?? 0;
    if (
      used >= this.limits.perAskerPerHour ||
      inWindow >= this.limits.brainPerWindow
    )
      return "rate-limited";
    const next: Ledger = {
      revision: base.revision + 1,
      hourStart: hourly ? now : base.hourStart,
      windowStart: renewed ? now : base.windowStart,
      inWindow: inWindow + 1,
      askers: { ...askers, [key]: used + 1 },
    };
    const written = current
      ? await this.ledger.compareAndSet("ledger", current, next)
      : await this.ledger.setIfNotExists("ledger", next);
    return written ? "allowed" : this.count(asker, attempts - 1);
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
export function visitorUrl(request: Request, peer: string | undefined): URL {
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
