import { AI_JOB_SLOTS } from "./slots";
import { spendSettledChannel } from "@brains/contracts";
import {
  DRAWN_PIECE_ID,
  familyDrawingId,
  redrawPieceJobContract,
  redrawPrompt,
  type paperstagePieceMetadataSchema,
} from "@brains/paperstage-format";
import type {
  EntityDefinition,
  EntityJobDeclaration,
  EntityReader,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { imageShape } from "../lib/image-shape";
import { keyGreen, keyOutGreen, trimToInk } from "../lib/key-out";
import { onGreen } from "../lib/on-green";
import { traceFlat } from "../lib/flat-trace";

type PieceDefinition = EntityDefinition<
  "paperstage-piece",
  typeof paperstagePieceMetadataSchema
>;

/** The longest side a drawing is kept at: a stage never shows it larger. */
const MAX_SIDE = 1024;

/** The bytes of a base64 data URL. */
function dataUrlBytes(dataUrl: string): Uint8Array {
  const payload = /^data:[^;,]+;base64,(.*)$/s.exec(dataUrl)?.[1];
  if (!payload) throw new Error("The image model sent no picture");
  return Uint8Array.from(Buffer.from(payload, "base64"));
}

/** A redrawn picture as it is kept: its bytes, what they are, and its size. */
interface Kept {
  bytes: Uint8Array;
  mediaType: string;
  format: string;
  width: number;
  height: number;
}

/** A raster family's drawing: keyed out of its green and kept as a small WebP. */
async function asWebp(drawn: Uint8Array): Promise<Kept> {
  const bytes = await new Bun.Image(keyOutGreen(drawn))
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .bytes();
  const { width, height } = await new Bun.Image(bytes).metadata();
  if (!width || !height) throw new Error("The cut-out came out empty");
  return { bytes, mediaType: "image/webp", format: "webp", width, height };
}

/** A flat drawing: keyed out, trimmed, snapped to its four tones and traced. */
function asSvg(drawn: Uint8Array): Kept {
  const trimmed = trimToInk(keyGreen(drawn));
  const svg = traceFlat(trimmed);
  return {
    bytes: new TextEncoder().encode(svg),
    mediaType: "image/svg+xml",
    format: "svg",
    width: trimmed.width,
    height: trimmed.height,
  };
}

/** The picture a piece is redrawn from: a drawn piece's, or a shelf image's. */
async function sourceOf(
  entities: EntityReader,
  piece: PieceDefinition,
  from: string,
): Promise<Uint8Array | undefined> {
  const found = await entities.readBytes(
    DRAWN_PIECE_ID.test(from) ? piece : imageShape,
    from,
  );
  return found?.bytes;
}

/**
 * Draw a piece again in another family from the piece itself: laid on
 * chroma green, redrawn by the image model in the family's technique with
 * everything it shows kept, and keyed out. A flat drawing is traced to an
 * SVG its stage colors; any other is kept as WebP. It is saved as the
 * piece's drawing for the family, `<piece>--<family>`; nothing is saved
 * unless it all succeeds.
 */
export function redrawPieceJob(
  piece: () => PieceDefinition,
): EntityJobDeclaration<typeof redrawPieceJobContract.input> {
  return contractJob(redrawPieceJobContract, {
    slots: AI_JOB_SLOTS,
    handle: async (context): Promise<{ id: string }> => {
      const { from, family, stage, spendLeaseId } = context.input;
      const runtime = entityRuntime(context);
      // A visitor's redraw settles its reservation in the brain's budget.
      const settle = async (cost: number | "unknown"): Promise<void> => {
        if (spendLeaseId)
          await context.messaging.publish(spendSettledChannel, {
            leaseId: spendLeaseId,
            cost,
          });
      };
      if (!runtime.images.canEdit()) {
        await settle(0);
        throw new Error("Redrawing is not available: no image model edits");
      }
      const source = await sourceOf(context.entities, piece(), from);
      if (!source) {
        await settle(0);
        throw new Error(`No picture to redraw: ${from}`);
      }
      const laid = await onGreen(source).catch(async (error: unknown) => {
        await settle(0);
        throw error;
      });
      await context.progress.report({ progress: 10, message: "Redrawing" });
      const drawn = await runtime.images
        .edit(
          { bytes: laid, mediaType: "image/png" },
          redrawPrompt(family, stage),
          {
            size: "1024x1024",
          },
        )
        .catch(async (error: unknown) => {
          // The provider may have billed a call that failed on the way back.
          await settle("unknown");
          throw error;
        });
      await settle(drawn.costMicroUsd ?? "unknown");
      await context.progress.report({ progress: 80, message: "Cutting out" });
      const bytes = dataUrlBytes(drawn.dataUrl);
      const kept = family === "flat" ? asSvg(bytes) : await asWebp(bytes);
      const id = familyDrawingId(from, family);
      const staged = await runtime.assets.stage(kept.bytes);
      await runtime.assets.save(
        piece(),
        id,
        {
          metadata: {
            family,
            from,
            ...(stage !== undefined && { stage }),
            mediaType: kept.mediaType,
            format: kept.format,
            width: kept.width,
            height: kept.height,
          },
          visibility: "public",
        },
        staged,
      );
      return { id };
    },
  });
}
