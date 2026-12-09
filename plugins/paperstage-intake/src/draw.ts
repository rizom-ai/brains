import { randomBytes } from "node:crypto";
import { assetRefSchema, type AssetRef } from "@brains/assets";
import { isPrivatePeer, peerNetwork } from "@brains/forms";
import {
  DRAWN_PIECE_ID,
  DRAWN_PIECE_PATH,
  drawPieceInputSchema,
  drawPieceJobContract,
  type DrawPieceInput,
} from "@brains/paperstage-format";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { PASTE_PAGE_PATH } from "./state";

/** Where a visitor asks for a piece, and where they watch it come. */
export const DRAW_PATH: string = `${PASTE_PAGE_PATH}/draw`;
/** Where a drawn piece is served, as `<id>.webp`. */
export const DRAWN_PATH: string = DRAWN_PIECE_PATH;

/** How many pieces one network may have drawn in an hour, and the brain in a day. */
export const DRAW_LIMITS: {
  readonly networkPerHour: number;
  readonly brainPerDay: number;
} = { networkPerHour: 6, brainPerDay: 100 };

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

const drawSchema = z.object({ jobId: z.string(), at: z.number() });

/** What drawing takes: a queue for the job, the pieces it saved, and a ledger. */
export interface DrawRuntime {
  /** Queue a draw; its job id. */
  queue(input: DrawPieceInput): Promise<string>;
  /** How a queued draw's job stands; null once it is gone. */
  jobStatus(jobId: string): Promise<string | null>;
  /** A drawn piece's stored content, read at public scope, if it is there. */
  storedPiece(id: string): Promise<string | null>;
  readAsset(ref: AssetRef): Promise<Uint8Array>;
  readonly state: IRuntimeStateNamespace;
}

/** Drawing, from a service's runtime. */
export function drawRuntime(runtime: ServiceRuntime): DrawRuntime {
  return {
    queue: (input) =>
      runtime.jobs.enqueue(drawPieceJobContract, input, {
        options: {
          source: "paperstage-draw",
          // Each draw costs money: a failed one is not drawn again.
          maxRetries: 0,
          // A visitor is watching it come: it goes before background work.
          priority: -10,
          metadata: { operationType: "content_operations" },
        },
      }),
    jobStatus: async (jobId) =>
      (await runtime.jobs.getStatus(jobId))?.status ?? null,
    storedPiece: async (id) =>
      (
        await runtime.entityReads.getEntityRaw({
          entityType: "paperstage-piece",
          id,
          visibilityScope: "public",
        })
      )?.content ?? null,
    readAsset: (ref) => runtime.entityReads.readAsset(ref),
    state: runtime.classRuntimeState,
  };
}

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const answer = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

/**
 * Drawing pieces on request: a visitor describes one, the brain draws it in
 * their stage's style, and the page polls until it is there. Each draw costs
 * money, so every one is counted against its network's hour and the brain's
 * day before it is queued, and never retried.
 */
export class PieceDrawing {
  private readonly ledger: IRuntimeStateStore<Ledger, Ledger>;
  private readonly draws: IRuntimeStateStore<z.output<typeof drawSchema>>;

  private readonly runtime: DrawRuntime;
  private readonly now: () => number;

  constructor(runtime: DrawRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
    this.ledger = runtime.state.scoped({
      namespace: "paperstage-draw-ledger",
      schema: ledgerSchema,
    });
    this.draws = runtime.state.scoped({
      namespace: "paperstage-draws",
      schema: drawSchema,
    });
  }

  /** The one route of its own: `POST /paperstage/draw`. The paste page's
   * route hands on `draw/<id>` and `drawn/<id>.webp`, which sit under it. */
  startRoute(): WebRouteDefinition {
    return {
      path: DRAW_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) =>
        this.start(request, transport?.remoteAddress),
    };
  }

  /** `POST /paperstage/draw` `{prompt, stage}`: queue a draw, if the limits allow. */
  async start(request: Request, peer: string | undefined): Promise<Response> {
    const url = visitorUrl(request, peer);
    if (url.pathname !== DRAW_PATH) return answer(404, { error: "not-found" });
    if (
      request.headers.get("origin") !== url.origin ||
      request.headers.get("sec-fetch-site") === "cross-site"
    )
      return answer(403, { error: "denied" });
    const network = peerNetwork(visitorAddress(request, peer));
    if (!network) return answer(403, { error: "denied" });
    const body: unknown = await request.json().catch(() => null);
    const id = `drawn-${randomBytes(10).toString("hex")}`;
    const input = drawPieceInputSchema.safeParse({
      ...(typeof body === "object" && body),
      id,
    });
    if (!input.success) return answer(400, { error: "invalid" });
    const admitted = await this.admit(network);
    if (admitted !== "allowed") return answer(429, { error: admitted });
    // A brain without the drawing package queues nothing.
    const jobId = await this.runtime.queue(input.data).catch(() => undefined);
    if (!jobId) return answer(503, { error: "unavailable" });
    await this.draws.set(id, { jobId, at: this.now() });
    return answer(202, { id, status: "drawing" });
  }

  /** `GET /paperstage/draw/<id>`: drawing, drawn (with its URL), or failed. */
  async progress(request: Request): Promise<Response> {
    const id = new URL(request.url).pathname.slice(DRAW_PATH.length + 1);
    if (!DRAWN_PIECE_ID.test(id)) return answer(404, { error: "not-found" });
    const draw = await this.draws.get(id);
    if (!draw) return answer(404, { error: "not-found" });
    if (await this.runtime.storedPiece(id))
      return answer(200, {
        id,
        status: "drawn",
        url: `${DRAWN_PATH}/${id}.webp`,
      });
    const job = await this.runtime.jobStatus(draw.jobId);
    const failed = job === null || job === "failed";
    return answer(200, { id, status: failed ? "failed" : "drawing" });
  }

  /** `GET /paperstage/drawn/<id>.webp`: a drawn piece's bytes. */
  async piece(request: Request): Promise<Response> {
    const file = new URL(request.url).pathname.slice(DRAWN_PATH.length + 1);
    const id = /^(.+)\.webp$/.exec(file)?.[1];
    const record =
      id && DRAWN_PIECE_ID.test(id) ? await this.runtime.storedPiece(id) : null;
    const ref = assetRefSchema.safeParse(record?.trim());
    if (!ref.success) return new Response("Not found", { status: 404 });
    const bytes = await this.runtime.readAsset(ref.data);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  /** Count a draw against the network's hour and the brain's day, atomically. */
  private async admit(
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
    if (used >= DRAW_LIMITS.networkPerHour || day >= DRAW_LIMITS.brainPerDay)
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
 * Whose draw it is: behind the brain's own proxy, the address Cloudflare
 * saw the visitor connect from; else the socket's. A forged header only
 * moves a draw to another network's hour: the brain's day still holds.
 */
function visitorAddress(
  request: Request,
  peer: string | undefined,
): string | undefined {
  const forwarded = request.headers.get("cf-connecting-ip")?.trim();
  return isPrivatePeer(peer) && forwarded ? forwarded : peer;
}
