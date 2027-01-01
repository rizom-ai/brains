import { spendSettledChannel } from "@brains/contracts";
import type {
  paperstagePieceMetadataSchema,
  StripDepth,
} from "@brains/paperstage-format";
import type { EntityDefinition, EntityJobContext } from "@brains/sdk/entities";
import type { EntityRuntimeImages } from "@brains/sdk/internal/entity-runtime";
import { keyOutGreen } from "../lib/key-out";
import { cutStrip } from "../lib/strip";

export type PieceDefinition = EntityDefinition<
  "paperstage-piece",
  typeof paperstagePieceMetadataSchema
>;

type DrawingContext = EntityJobContext<{ spendLeaseId?: string | undefined }>;

export async function settleDrawing(
  context: DrawingContext,
  cost: number | "unknown",
): Promise<void> {
  const { spendLeaseId } = context.input;
  if (spendLeaseId) {
    await context.messaging.publish(spendSettledChannel, {
      leaseId: spendLeaseId,
      cost,
    });
  }
}

/** Settle the provider call before decoding, even if the picture is unusable. */
export async function settleAndReadDrawing(
  context: DrawingContext,
  request: ReturnType<EntityRuntimeImages["generate"]>,
): Promise<Uint8Array> {
  const drawn = await request.catch(async (error: unknown) => {
    // The provider may have billed a call that failed on the way back.
    await settleDrawing(context, "unknown");
    throw error;
  });
  await settleDrawing(context, drawn.costMicroUsd ?? "unknown");
  await context.progress.report({ progress: 80, message: "Cutting out" });
  const payload = /^data:[^;,]+;base64,(.*)$/s.exec(drawn.dataUrl)?.[1];
  if (!payload) throw new Error("The image model sent no picture");
  return Uint8Array.from(Buffer.from(payload, "base64"));
}

export interface KeptDrawing {
  bytes: Uint8Array;
  mediaType: string;
  format: string;
  width: number;
  height: number;
}

/** A stage never shows the long side of a raster drawing larger than this. */
const MAX_SIDE = 1024;

export async function asWebp(
  drawn: Uint8Array,
  strip?: StripDepth,
): Promise<KeptDrawing> {
  const cut = strip ? cutStrip(drawn, strip) : keyOutGreen(drawn);
  const bytes = await new Bun.Image(cut)
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .bytes();
  const { width, height } = await new Bun.Image(bytes).metadata();
  if (!width || !height) throw new Error("The cut-out came out empty");
  return { bytes, mediaType: "image/webp", format: "webp", width, height };
}
