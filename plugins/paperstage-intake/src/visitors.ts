import {
  countedNetwork,
  isPrivatePeer,
  type CountedNetwork,
} from "@brains/utils/network";
import type { WebRouteTransportContext } from "@brains/sdk/internal/interface-runtime";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { PaidCall, PaidCalls } from "./paid-calls";

/** How many asks one asker (a network, a showing) may make in an hour. What
 * the brain pays for as a whole is bounded by its budget alone. */
export interface VisitorLimits {
  readonly perAskerPerHour: number;
  /**
   * How many asks visitors the brain cannot tell apart may make in an hour
   * together: behind a proxy it was not told about, they all have one address.
   * Every limit on a network names it; without it they count as one asker.
   */
  readonly togetherPerHour?: number;
}

export const HOUR = 3_600_000;

/** How many askers one hour's record holds, so it stays a small one. */
const MAX_ASKERS = 2_000;

const ledgerSchema = z.object({
  revision: z.number().int(),
  hourStart: z.number(),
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
 * Asks counted per asker per hour, atomically, in the brain's runtime
 * state, so a restart remembers them and every process shares them. A full
 * record forgets whoever asked least, so one more asker neither grows it nor
 * is turned away, and an asker whose hour is used stays refused.
 */
export class HourlyCount {
  private readonly ledger: IRuntimeStateStore<Ledger, Ledger>;
  private readonly limits: VisitorLimits;
  private readonly now: () => number;

  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    namespace: string,
    limits: VisitorLimits,
    now: () => number,
  ) {
    this.ledger = state.scoped({ namespace, schema: ledgerSchema });
    this.limits = limits;
    this.now = now;
  }

  /** Count one ask from `asker`, if its hour has room. */
  async count(
    asker: string | CountedNetwork,
    attempts = 8,
  ): Promise<"allowed" | "rate-limited" | "busy"> {
    if (attempts === 0) return "busy";
    const now = this.now();
    const current = await this.ledger.get("ledger");
    const base = current ?? { revision: 0, hourStart: now, askers: {} };
    const hourly = now - base.hourStart >= HOUR;
    const { name, limited } =
      typeof asker === "string" ? { name: asker, limited: true } : asker;
    const { perAskerPerHour, togetherPerHour = perAskerPerHour } = this.limits;
    const key = sha256Hex(name);
    const askers = hourly ? {} : base.askers;
    const used = askers[key] ?? 0;
    if (used >= (limited ? perAskerPerHour : togetherPerHour))
      return "rate-limited";
    const next: Ledger = {
      revision: base.revision + 1,
      hourStart: hourly ? now : base.hourStart,
      askers: { ...(used ? askers : withRoom(askers)), [key]: used + 1 },
    };
    const written = current
      ? await this.ledger.compareAndSet("ledger", current, next)
      : await this.ledger.setIfNotExists("ledger", next);
    return written ? "allowed" : this.count(asker, attempts - 1);
  }
}

/** The hour's askers, without the one that asked least when they are full. */
function withRoom(askers: Ledger["askers"]): Ledger["askers"] {
  const entries = Object.entries(askers);
  if (entries.length < MAX_ASKERS) return askers;
  const [least] = entries.reduce((low, entry) =>
    entry[1] < low[1] ? entry : low,
  );
  return Object.fromEntries(entries.filter(([key]) => key !== least));
}

/** Whether a paid call may go ahead, and the reservation it holds if so. */
export type Admission =
  | { status: "allowed"; leaseId: string }
  | { status: "rate-limited" | "spent" | "busy" };

/**
 * What visitors ask for that costs the brain money: every ask reserves its
 * quote in the brain's budget for calls made for other people, then is
 * counted against its asker's hour. The budget is the brain's one bound;
 * the hour keeps one asker, or everyone it cannot tell apart, from spending
 * all of it at once.
 */
export class VisitorLedger {
  private readonly hours: HourlyCount;
  private readonly paid: PaidCalls;

  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    namespace: string,
    limits: VisitorLimits,
    now: () => number,
    paid: PaidCalls,
  ) {
    this.hours = new HourlyCount(state, namespace, limits, now);
    this.paid = paid;
  }

  /**
   * Admit one paid `call` from `asker`: "spent" when the brain's budget has
   * no room (or none is set), "rate-limited" when the asker's hour is used.
   * An admitted call holds a reservation its caller settles.
   */
  async admit(
    asker: string | CountedNetwork,
    call: PaidCall,
  ): Promise<Admission> {
    const reserved = await this.paid.reserve(call);
    if (reserved.kind === "refused")
      return { status: reserved.reason === "busy" ? "busy" : "spent" };
    const counted = await this.hours.count(asker);
    if (counted === "allowed")
      return { status: "allowed", leaseId: reserved.leaseId };
    // Refused after all: the call is never made, so nothing is charged.
    await this.paid.settle(reserved.leaseId, 0);
    return { status: counted };
  }

  /** Settle an admitted call: its measured cost, `unknown` for its quote, 0 when never made. */
  settle(leaseId: string, cost: number | "unknown"): Promise<void> {
    return this.paid.settle(leaseId, cost);
  }
}

/**
 * The visitor's network, for a POST from the brain's own page at `path`;
 * or the answer that refuses it: another path, another site's page, or a
 * request with no visitor address.
 */
export function visitorNetwork(
  request: Request,
  transport: WebRouteTransportContext | undefined,
  path: string,
): CountedNetwork | Response {
  const url = visitorUrl(request, transport);
  if (url.pathname !== path) return answer(404, { error: "not-found" });
  if (
    request.headers.get("origin") !== url.origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return answer(403, { error: "denied" });
  // The address the host resolved through the brain's configured proxy.
  return (
    countedNetwork(transport?.visitorAddress ?? transport?.remoteAddress) ??
    answer(403, { error: "denied" })
  );
}

/**
 * The URL the visitor used. The brain's own proxy, a private peer, forwards
 * https as plain http and says so; nothing is taken from a public peer.
 */
export function visitorUrl(
  request: Request,
  transport: WebRouteTransportContext | undefined,
): URL {
  const url = new URL(request.url);
  if (
    url.protocol === "http:" &&
    isPrivatePeer(transport?.remoteAddress) &&
    request.headers.get("x-forwarded-proto")?.trim().toLowerCase() === "https"
  )
    url.protocol = "https:";
  return url;
}
