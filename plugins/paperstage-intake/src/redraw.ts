import {
  DRAWN_PIECE_ID,
  IMAGE_ID,
  DRAWN_FAMILIES,
  STAGE_NAME,
  familyDrawingFrom,
  familyDrawingId,
  familyDrawingUrl,
  pictureFamily,
  redrawPieceJobContract,
  type FamilyDrawings,
  type RedrawPieceInput,
  type DrawnFamily,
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
import { DRAW_LIMITS, DRAWS_NAMESPACE, drawRecordSchema } from "./draw";
import {
  PAID_CALL_COST_MICRO_USD,
  busPaidCalls,
  type PaidCalls,
} from "./paid-calls";
import { servedSets } from "./sets";
import { PASTE_PAGE_PATH } from "./state";
import { VisitorLedger, answer, visitorNetwork } from "./visitors";

/** Where a visitor asks for a talk's pictures in another family. */
export const REDRAW_PATH: string = `${PASTE_PAGE_PATH}/redraw`;
/** Where the editor reads which family each picture is in, and its drawings. */
export const DRAWINGS_PATH: string = `${PASTE_PAGE_PATH}/drawings`;

/** The picture an actor line names. */
const ACTOR_SRC = /<!--\s*\.actor\b[^>]*?\bsrc="([^"]+)"/g;

/** The most pictures one ask names: a talk's, never a shelf's. */
const MAX_PIECES = 40;

/** A piece's own family, and its drawings in the others, by family. */
export interface PieceFamily {
  family: DrawnFamily;
  drawings: Partial<Record<DrawnFamily, string>>;
}

/** What redrawing takes: a queue for the job, the pieces it reads, the shelves, and a ledger. */
export interface RedrawRuntime {
  /** Queue a redraw; its job id. */
  queue(input: RedrawPieceInput): Promise<string>;
  /** How a queued job stands; null once it is gone. */
  jobStatus(jobId: string): Promise<string | null>;
  /** A drawn piece or a drawing, read at public scope, if it is there. */
  piece(id: string): Promise<{ metadata: Record<string, unknown> } | null>;
  /** The family of every piece on the brain's published shelves, by image id. */
  shelf(): Promise<Readonly<Record<string, DrawnFamily>>>;
  readonly state: IRuntimeStateNamespace;
  /** The brain's budget for calls made for other people. */
  readonly paid: PaidCalls;
}

/** The email gate a redraw goes through, as drawing does. */
export type RedrawAccess = Pick<DrawAccess, "drawerOf" | "take" | "refund">;

/** The family a shelf's pieces are in: the one its stages share, else cut paper. */
export function shelfFamily(stages: readonly string[]): DrawnFamily {
  const families = new Set(stages.map(pictureFamily));
  const [only] = families;
  return families.size === 1 && only ? only : "cut-paper";
}

/** Redrawing, from a service's runtime. */
export function redrawRuntime(runtime: ServiceRuntime): RedrawRuntime {
  return {
    queue: (input) =>
      runtime.jobs.enqueue(redrawPieceJobContract, input, {
        options: {
          source: "paperstage-redraw",
          // Each redraw costs money: a failed one is not drawn again.
          maxRetries: 0,
          priority: input.spendLeaseId ? -10 : 0,
          metadata: { operationType: "content_operations" },
        },
      }),
    jobStatus: async (jobId) =>
      (await runtime.jobs.getStatus(jobId))?.status ?? null,
    piece: async (
      id,
    ): Promise<{ metadata: Record<string, unknown> } | null> => {
      const found = await runtime.entityReads.getEntityRaw({
        entityType: "paperstage-piece",
        id,
        visibilityScope: "public",
      });
      return found ? { metadata: found.metadata } : null;
    },
    shelf: async (): Promise<Readonly<Record<string, DrawnFamily>>> =>
      Object.fromEntries(
        (await servedSets(runtime)).flatMap((set) =>
          set.pieces.map((piece) => [piece.id, shelfFamily(set.stages)]),
        ),
      ),
    state: runtime.classRuntimeState,
    paid: busPaidCalls(runtime.messaging),
  };
}

const startSchema = z.object({
  ids: z.array(z.string().max(120).regex(IMAGE_ID)).min(1).max(MAX_PIECES),
  family: z.enum(DRAWN_FAMILIES),
  /** The stage asked from: a stage with a style of its own draws in it. */
  stage: z.string().max(60).regex(STAGE_NAME).optional(),
});

/** A drawing a redraw ask names: drawn already, or on its way. */
interface Asked {
  from: string;
  id: string;
  status: "drawn" | "drawing";
  url?: string;
}

/** The drawings the shelves lack, and what drawing them all would cost. */
export interface ShelfPlan {
  pieces: number;
  existing: number;
  missing: { from: string; family: DrawnFamily }[];
  estimatedMicroUsd: number;
}

/**
 * A talk's pictures drawn in another family: when a talk moves to a stage
 * whose family its pictures are not in, the editor offers to draw them in
 * it. Each drawing goes through the same gate as drawing a piece: a
 * verified email with room in its day, the network's hour and the brain's
 * budget. Only pieces the brain serves are drawn: its shelves and the
 * pieces drawn for visitors.
 */
export class PieceRedrawing {
  private readonly runtime: RedrawRuntime;
  private readonly ledger: VisitorLedger;
  private readonly draws: IRuntimeStateStore<z.output<typeof drawRecordSchema>>;
  private readonly now: () => number;
  private readonly access: RedrawAccess | undefined;

  constructor(
    runtime: RedrawRuntime,
    now: () => number = Date.now,
    access?: RedrawAccess,
  ) {
    this.runtime = runtime;
    this.now = now;
    this.access = access;
    // One hour per network for drawing and redrawing alike.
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

  /** `POST /paperstage/redraw`. */
  startRoute(): WebRouteDefinition {
    return {
      path: REDRAW_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.start(request, transport),
    };
  }

  /**
   * The family each served piece is in, and its drawings in the others;
   * an id the brain does not serve is left out.
   */
  async families(ids: readonly string[]): Promise<Record<string, PieceFamily>> {
    const shelf = await this.runtime.shelf();
    const found = await Promise.all(
      [...new Set(ids)].map(async (id): Promise<[string, PieceFamily][]> => {
        const family = await this.familyOf(id, shelf);
        if (!family) return [];
        const others = DRAWN_FAMILIES.filter((one) => one !== family);
        const drawn = await Promise.all(
          others.map(async (other) => {
            const drawing = familyDrawingId(id, other);
            return (await this.runtime.piece(drawing))
              ? [[other, familyDrawingUrl(drawing)] as const]
              : [];
          }),
        );
        return [[id, { family, drawings: Object.fromEntries(drawn.flat()) }]];
      }),
    );
    return Object.fromEntries(found.flat());
  }

  /** A served piece's own family; undefined for one the brain does not serve. */
  private async familyOf(
    id: string,
    shelf: Readonly<Record<string, DrawnFamily>>,
  ): Promise<DrawnFamily | undefined> {
    if (familyDrawingFrom(id)) return undefined;
    if (DRAWN_PIECE_ID.test(id)) {
      const metadata = (await this.runtime.piece(id))?.metadata;
      if (!metadata) return undefined;
      const family = DRAWN_FAMILIES.find((one) => one === metadata["family"]);
      const stage = metadata["stage"];
      return family ?? pictureFamily(typeof stage === "string" ? stage : null);
    }
    return shelf[id];
  }

  /** Each picture an outline names that has drawings in other families: them, by family. */
  async drawingsIn(content: string): Promise<FamilyDrawings> {
    const ids = [...content.matchAll(ACTOR_SRC)].flatMap((match) =>
      match[1] ? [match[1]] : [],
    );
    const pieces = await this.families(ids.slice(0, MAX_PIECES * 2));
    return Object.fromEntries(
      Object.entries(pieces).map(([id, piece]) => [id, piece.drawings]),
    );
  }

  /** `GET /paperstage/drawings?ids=a,b`: {pieces: {id: {family, drawings}}}. */
  async lookup(request: Request): Promise<Response> {
    const ids = (new URL(request.url).searchParams.get("ids") ?? "")
      .split(",")
      .filter((id) => id.length <= 120 && IMAGE_ID.test(id))
      .slice(0, MAX_PIECES);
    return answer(200, { pieces: await this.families(ids) });
  }

  /** Whether a drawing is already on its way. */
  private async underway(id: string): Promise<boolean> {
    const draw = await this.draws.get(id);
    if (!draw) return false;
    const status = await this.runtime.jobStatus(draw.jobId);
    return status !== null && status !== "failed" && status !== "completed";
  }

  /**
   * `POST /paperstage/redraw` `{ids, family, stage?}`: queue a drawing in `family`
   * for each named piece the brain serves that is in another family and
   * has none yet; one drawn or on its way is reported, not drawn again.
   * Stops at the first limit, keeping what it queued.
   */
  async start(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, REDRAW_PATH);
    if (network instanceof Response) return network;
    const parsed = startSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return answer(400, { error: "invalid" });
    const person = this.access
      ? await this.access.drawerOf(request)
      : undefined;
    if (this.access && !person) return answer(401, { error: "email-needed" });
    const { family, stage } = parsed.data;
    const pieces = await this.families(parsed.data.ids);
    const wanted = Object.entries(pieces).filter(
      ([, piece]) => piece.family !== family,
    );
    const asked: Asked[] = [];
    let stopped: string | undefined;
    for (const [from, piece] of wanted) {
      const id = familyDrawingId(from, family);
      const url = piece.drawings[family];
      if (url) {
        asked.push({ from, id, status: "drawn", url });
        continue;
      }
      if (await this.underway(id)) {
        asked.push({ from, id, status: "drawing" });
        continue;
      }
      stopped = await this.queueOne(network, person, from, family, stage);
      if (stopped) break;
      asked.push({ from, id, status: "drawing" });
    }
    return answer(202, {
      family,
      drawings: asked,
      ...(stopped !== undefined && { stopped }),
    });
  }

  /** One redraw through the gate and into the queue; why it stopped, if it did. */
  private async queueOne(
    network: string,
    person: string | undefined,
    from: string,
    family: DrawnFamily,
    stage: string | undefined,
  ): Promise<string | undefined> {
    if (this.access && person && (await this.access.take(person)) !== "allowed")
      return "allowance";
    const giveBack = async (): Promise<void> => {
      if (this.access && person) await this.access.refund(person);
    };
    const admitted = await this.ledger.admit(network, "redraw");
    if (admitted.status !== "allowed") {
      await giveBack();
      return admitted.status;
    }
    const jobId = await this.runtime
      .queue({
        from,
        family,
        ...(stage !== undefined && { stage }),
        spendLeaseId: admitted.leaseId,
      })
      .catch(() => undefined);
    if (!jobId) {
      await this.ledger.settle(admitted.leaseId, 0);
      await giveBack();
      return "unavailable";
    }
    await this.draws.set(familyDrawingId(from, family), {
      jobId,
      at: this.now(),
      ...(person !== undefined && { person }),
    });
    return undefined;
  }

  /** The drawings every shelf piece lacks in the families it is not in. */
  async shelfPlan(): Promise<ShelfPlan> {
    const shelf = await this.runtime.shelf();
    const ids = Object.keys(shelf).sort();
    const pieces = await this.families(ids);
    const all = ids.flatMap((from) =>
      DRAWN_FAMILIES.filter(
        (family) => family !== (pieces[from]?.family ?? shelf[from]),
      ).map((family) => ({
        from,
        family,
        drawn: !!pieces[from]?.drawings[family],
      })),
    );
    const missing = all
      .filter((one) => !one.drawn)
      .map(({ from, family }) => ({ from, family }));
    return {
      pieces: ids.length,
      existing: all.length - missing.length,
      missing,
      estimatedMicroUsd: missing.length * PAID_CALL_COST_MICRO_USD.redraw,
    };
  }

  /**
   * Queue a plan's drawings for the owner: no lease, as the owner's own
   * work is not paid from the budget for visitors. Its count.
   */
  async queueShelf(plan: ShelfPlan): Promise<number> {
    const queued = await Promise.all(
      plan.missing.map(async ({ from, family }) => {
        const id = familyDrawingId(from, family);
        if (await this.underway(id)) return 0;
        const jobId = await this.runtime.queue({ from, family });
        await this.draws.set(id, { jobId, at: this.now() });
        return 1;
      }),
    );
    return queued.reduce<number>((sum, one) => sum + one, 0);
  }
}
