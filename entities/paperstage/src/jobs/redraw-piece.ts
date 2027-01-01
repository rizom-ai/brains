import {
  DRAWN_PIECE_ID,
  familyDrawingId,
  redrawPieceJobContract,
  redrawPrompt,
} from "@brains/paperstage-format";
import type { EntityJobDeclaration, EntityReader } from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { imageShape } from "../lib/image-shape";
import { keyGreen, trimToInk } from "../lib/key-out";
import { onGreen } from "../lib/on-green";
import { traceFlat } from "../lib/flat-trace";
import {
  asWebp,
  settleDrawing,
  settleAndReadDrawing,
  type KeptDrawing,
  type PieceDefinition,
} from "./piece-drawing";
import { AI_JOB_SLOTS } from "./slots";

/** A flat drawing: keyed out, trimmed, snapped to its four tones and traced. */
function asSvg(drawn: Uint8Array): KeptDrawing {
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
 * Redraw a piece in another family's style using the original as a reference.
 * Flat drawings become SVGs the stage can color. The other families use WebP.
 * Each drawing is saved under its own `<piece>--<family>` id.
 */
export function redrawPieceJob(
  piece: () => PieceDefinition,
): EntityJobDeclaration<typeof redrawPieceJobContract.input> {
  return contractJob(redrawPieceJobContract, {
    slots: AI_JOB_SLOTS,
    handle: async (context): Promise<{ id: string }> => {
      const { from, family, stage } = context.input;
      const runtime = entityRuntime(context);
      if (!runtime.images.canEdit()) {
        await settleDrawing(context, 0);
        throw new Error("Redrawing is not available: no image model edits");
      }
      const source = await sourceOf(context.entities, piece(), from);
      if (!source) {
        await settleDrawing(context, 0);
        throw new Error(`No picture to redraw: ${from}`);
      }
      const laid = await onGreen(source).catch(async (error: unknown) => {
        await settleDrawing(context, 0);
        throw error;
      });
      await context.progress.report({ progress: 10, message: "Redrawing" });
      const request = runtime.images.edit(
        { bytes: laid, mediaType: "image/png" },
        redrawPrompt(family, stage),
        { size: "1024x1024" },
      );
      const drawn = await settleAndReadDrawing(context, request);
      const { bytes, ...imageMetadata } =
        family === "flat" ? asSvg(drawn) : await asWebp(drawn);
      const id = familyDrawingId(from, family);
      const staged = await runtime.assets.stage(bytes);
      await runtime.assets.save(
        piece(),
        id,
        {
          metadata: {
            family,
            from,
            ...(stage !== undefined && { stage }),
            ...imageMetadata,
          },
          visibility: "public",
        },
        staged,
      );
      return { id };
    },
  });
}
