import {
  drawFamily,
  drawPieceJobContract,
  drawPrompt,
  drawStripPrompt,
} from "@brains/paperstage-format";
import type { EntityJobDeclaration } from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import {
  asWebp,
  settleDrawing,
  settleAndReadDrawing,
  type PieceDefinition,
} from "./piece-drawing";
import { AI_JOB_SLOTS } from "./slots";

/**
 * Draw and cut out a piece in its stage's style. Scenery strips use a wide
 * canvas and keep only the layer for their depth. Save only the finished image.
 */
export function drawPieceJob(
  piece: () => PieceDefinition,
): EntityJobDeclaration<typeof drawPieceJobContract.input> {
  return contractJob(drawPieceJobContract, {
    slots: AI_JOB_SLOTS,
    handle: async (context): Promise<{ id: string }> => {
      const { id, prompt, stage, kind, depth } = context.input;
      const strip = kind === "strip" && depth ? depth : undefined;
      const runtime = entityRuntime(context);
      if (!runtime.images.canGenerate()) {
        await settleDrawing(context, 0);
        throw new Error("Drawing is not available: no image model");
      }
      await context.progress.report({ progress: 10, message: "Drawing" });
      const request = strip
        ? runtime.images.generate(drawStripPrompt(stage, strip, prompt), {
            aspectRatio: "16:9",
          })
        : runtime.images.generate(drawPrompt(stage, prompt), {
            aspectRatio: "1:1",
          });
      const drawn = await settleAndReadDrawing(context, request);
      const { bytes, ...imageMetadata } = await asWebp(drawn, strip);
      const staged = await runtime.assets.stage(bytes);
      await runtime.assets.save(
        piece(),
        id,
        {
          metadata: {
            prompt,
            stage,
            family: drawFamily(stage),
            kind,
            ...(strip ? { depth: strip } : {}),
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
