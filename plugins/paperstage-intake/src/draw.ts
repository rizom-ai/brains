import { randomBytes } from "node:crypto";
import { assetRefSchema, type AssetRef } from "@brains/assets";
import {
  DRAWN_PIECE_ID,
  DRAWN_PIECE_PATH,
  drawPieceInputSchema,
  familyDrawingFrom,
  familyDrawingUrl,
  drawPieceJobContract,
  withCurrentFlatTones,
  type DrawPieceInput,
} from "@brains/paperstage-format";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { DrawAccess } from "./access";
import { jobPlaceOf, type JobPlace } from "./job-place";
import { busPaidCalls, type PaidCalls } from "./paid-calls";
import { PASTE_PAGE_PATH } from "./state";
import {
  VisitorLedger,
  answer,
  visitorNetwork,
  type VisitorLimits,
} from "./visitors";

/** Where a visitor asks for a piece, and where they watch it come. */
export const DRAW_PATH: string = `${PASTE_PAGE_PATH}/draw`;
/** Where a drawn piece is served, as `<id>.webp`. */
export const DRAWN_PATH: string = DRAWN_PIECE_PATH;

/** How many pieces one network may have drawn in an hour; the brain draws as many as its budget pays for. */
export const DRAW_LIMITS: VisitorLimits = { perAskerPerHour: 6 };

/** Where queued draws and redraws are kept, by the id they will be saved as. */
export const DRAWS_NAMESPACE: string = "paperstage-draws";

/** A queued draw or redraw: its job, when, and whose day it was counted against. */
export const drawRecordSchema: z.ZodObject<{
  jobId: z.ZodString;
  at: z.ZodNumber;
  person: z.ZodOptional<z.ZodString>;
  refunded: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  jobId: z.string(),
  at: z.number(),
  /** Whose day it was counted against, and whether it was given back. */
  person: z.string().optional(),
  refunded: z.boolean().optional(),
});

/** What drawing takes: a queue for the job, the pieces it saved, and a ledger. */
export interface DrawRuntime {
  /** Queue a draw; its job id. */
  queue(input: DrawPieceInput): Promise<string>;
  /** Where a queued draw's job stands; null once it is gone. */
  jobPlace(jobId: string): Promise<JobPlace | null>;
  /** A drawn piece's stored content, read at public scope, if it is there. */
  storedPiece(id: string): Promise<string | null>;
  readAsset(ref: AssetRef): Promise<Uint8Array>;
  readonly state: IRuntimeStateNamespace;
  /** The brain's budget for calls made for other people. */
  readonly paid: PaidCalls;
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
    jobPlace: (jobId) => jobPlaceOf(runtime.jobs, jobId),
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
    paid: busPaidCalls(runtime.messaging),
  };
}

/**
 * Drawing pieces on request: a visitor describes one, the brain draws it in
 * their stage's style, and the page polls until it is there. Each draw costs
 * money, so every one is counted against its network's hour and the brain's
 * day before it is queued, and never retried.
 */
export class PieceDrawing {
  private readonly ledger: VisitorLedger;
  private readonly draws: IRuntimeStateStore<z.output<typeof drawRecordSchema>>;

  private readonly runtime: DrawRuntime;
  private readonly now: () => number;
  private readonly access: DrawAccess | undefined;

  constructor(
    runtime: DrawRuntime,
    now: () => number = Date.now,
    access?: DrawAccess,
  ) {
    this.runtime = runtime;
    this.now = now;
    this.access = access;
    this.ledger = new VisitorLedger(
      runtime.state,
      "paperstage-draw-asks",
      DRAW_LIMITS,
      now,
      runtime.paid,
    );
    this.draws = runtime.state.scoped({
      namespace: DRAWS_NAMESPACE,
      schema: drawRecordSchema,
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
      handler: (request, transport) => this.start(request, transport),
    };
  }

  /** `POST /paperstage/draw` `{prompt, stage}`: queue a draw, if the limits allow. */
  async start(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, DRAW_PATH);
    if (network instanceof Response) return network;
    const body: unknown = await request.json().catch(() => null);
    const id = `drawn-${randomBytes(10).toString("hex")}`;
    const input = drawPieceInputSchema.safeParse({
      ...(typeof body === "object" && body),
      id,
    });
    if (!input.success) return answer(400, { error: "invalid" });
    // Behind an email: a verified browser, with room in its address's day.
    const person = this.access
      ? await this.access.drawerOf(request)
      : undefined;
    if (this.access && !person) return answer(401, { error: "email-needed" });
    if (this.access && person && (await this.access.take(person)) !== "allowed")
      return answer(429, { error: "allowance" });
    const giveBack = async (): Promise<void> => {
      if (this.access && person) await this.access.refund(person);
    };
    const admitted = await this.ledger.admit(
      network,
      input.data.kind === "strip" ? "strip" : "piece",
    );
    if (admitted.status !== "allowed") {
      await giveBack();
      return answer(429, { error: admitted.status });
    }
    // A brain without the drawing package queues nothing.
    // The draw job settles the lease to what the drawing cost.
    const jobId = await this.runtime
      .queue({ ...input.data, spendLeaseId: admitted.leaseId })
      .catch(() => undefined);
    if (!jobId) {
      await this.ledger.settle(admitted.leaseId, 0);
      await giveBack();
      return answer(503, { error: "unavailable" });
    }
    await this.draws.set(id, {
      jobId,
      at: this.now(),
      ...(person !== undefined && { person }),
    });
    return answer(202, { id, status: "drawing" });
  }

  /** `GET /paperstage/draw/<id>`: drawing, drawn (with its URL), or failed. */
  async progress(request: Request): Promise<Response> {
    const id = new URL(request.url).pathname.slice(DRAW_PATH.length + 1);
    if (!servedUrl(id)) return answer(404, { error: "not-found" });
    const draw = await this.draws.get(id);
    if (!draw) return answer(404, { error: "not-found" });
    if (await this.runtime.storedPiece(id))
      return answer(200, {
        id,
        status: "drawn",
        url: servedUrl(id),
      });
    const place = await this.runtime.jobPlace(draw.jobId);
    const failed = place === null || place.status === "failed";
    // A draw that did not come out is not counted: given back once.
    if (failed && draw.person && !draw.refunded && this.access) {
      const marked = await this.draws.compareAndSet(id, draw, {
        ...draw,
        refunded: true,
      });
      if (marked) await this.access.refund(draw.person);
    }
    if (failed) return answer(200, { id, status: "failed" });
    // Waiting for a slot: the page says how many are ahead.
    if (place.status === "pending")
      return answer(200, { id, status: "waiting", ahead: place.ahead });
    return answer(200, { id, status: "drawing" });
  }

  /**
   * `GET /paperstage/drawn/<id>.webp`: a drawn piece's bytes, or a drawing
   * of a piece in another family's, a flat one as `<id>.svg`.
   */
  async piece(request: Request): Promise<Response> {
    const file = new URL(request.url).pathname.slice(DRAWN_PATH.length + 1);
    const id = /^(.+)\.(?:webp|svg)$/.exec(file)?.[1];
    const served = id ? servedUrl(id) : undefined;
    const record =
      id && served === `${DRAWN_PATH}/${file}`
        ? await this.runtime.storedPiece(id)
        : null;
    const svg = file.endsWith(".svg");
    const bytes = await this.bytesOf(record, svg);
    if (!bytes) return new Response("Not found", { status: 404 });
    // A drawing traced before a tone changed is served in today's tones.
    const body = svg
      ? withCurrentFlatTones(new TextDecoder().decode(bytes))
      : Buffer.from(bytes);
    return new Response(body, {
      headers: {
        "Content-Type": svg ? "image/svg+xml" : "image/webp",
        // A traced drawing is shapes only: nothing in it may run or load.
        ...(svg && {
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'none'",
        }),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  /** A stored piece's bytes: its asset's, or a flat drawing's inline SVG. */
  private async bytesOf(
    record: string | null,
    svg: boolean,
  ): Promise<Uint8Array | null> {
    const content = record?.trim() ?? "";
    const ref = assetRefSchema.safeParse(content);
    if (ref.success) return this.runtime.readAsset(ref.data);
    const inline = svg ? INLINE_SVG.exec(content)?.[1] : undefined;
    return inline ? Uint8Array.from(Buffer.from(inline, "base64")) : null;
  }
}

/** An SVG held inline: a flat drawing read back from its file, which has no asset. */
const INLINE_SVG = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=\s]+)$/;

/**
 * Where a drawn piece, or a piece's drawing in another family, is served;
 * undefined for any other id.
 */
function servedUrl(id: string): string | undefined {
  if (DRAWN_PIECE_ID.test(id)) return `${DRAWN_PATH}/${id}.webp`;
  return familyDrawingFrom(id) ? familyDrawingUrl(id) : undefined;
}
