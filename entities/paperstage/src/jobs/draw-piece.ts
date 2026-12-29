import { AI_JOB_SLOTS } from "./slots";
import { spendSettledChannel } from "@brains/contracts";
import {
  drawFamily,
  drawPieceJobContract,
  drawPrompt,
  drawStripPrompt,
  type paperstagePieceMetadataSchema,
} from "@brains/paperstage-format";
import type {
  EntityDefinition,
  EntityJobDeclaration,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { keyOutGreen } from "../lib/key-out";
import { cutStrip } from "../lib/strip";

type PieceDefinition = EntityDefinition<
  "paperstage-piece",
  typeof paperstagePieceMetadataSchema
>;

/** The longest side a drawn piece is kept at: a stage never shows it larger. */
const MAX_SIDE = 1024;

/** The bytes of a base64 data URL. */
function dataUrlBytes(dataUrl: string): Uint8Array {
  const payload = /^data:[^;,]+;base64,(.*)$/s.exec(dataUrl)?.[1];
  if (!payload) throw new Error("The image model sent no picture");
  return Uint8Array.from(Buffer.from(payload, "base64"));
}

/**
 * Draw a piece in its stage family's style on chroma green, key the green out, and
 * keep it as a small WebP. A strip of scenery is drawn wide and cut to a
 * shallow full-width layer for its depth instead. Nothing is saved unless it all succeeds, so a
 * piece that exists is always a whole one; a failed draw is the job's.
 */
export function drawPieceJob(
  piece: () => PieceDefinition,
): EntityJobDeclaration<typeof drawPieceJobContract.input> {
  return contractJob(drawPieceJobContract, {
    slots: AI_JOB_SLOTS,
    handle: async (context): Promise<{ id: string }> => {
      const { id, prompt, stage, kind, depth, spendLeaseId } = context.input;
      const strip = kind === "strip" && depth ? depth : undefined;
      const runtime = entityRuntime(context);
      // A visitor's draw settles its reservation in the brain's budget.
      const settle = async (cost: number | "unknown"): Promise<void> => {
        if (spendLeaseId)
          await context.messaging.publish(spendSettledChannel, {
            leaseId: spendLeaseId,
            cost,
          });
      };
      if (!runtime.images.canGenerate()) {
        await settle(0);
        throw new Error("Drawing is not available: no image model");
      }
      await context.progress.report({ progress: 10, message: "Drawing" });
      const drawn = await (
        strip
          ? runtime.images.generate(drawStripPrompt(stage, strip, prompt), {
              aspectRatio: "16:9",
            })
          : runtime.images.generate(drawPrompt(stage, prompt), {
              aspectRatio: "1:1",
            })
      ).catch(async (error: unknown) => {
        // The provider may have billed a call that failed on the way back.
        await settle("unknown");
        throw error;
      });
      await settle(drawn.costMicroUsd ?? "unknown");
      await context.progress.report({ progress: 80, message: "Cutting out" });
      const bytes = dataUrlBytes(drawn.dataUrl);
      const cut = strip ? cutStrip(bytes, strip) : keyOutGreen(bytes);
      const webp = await new Bun.Image(cut)
        .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .bytes();
      const { width, height } = await new Bun.Image(webp).metadata();
      if (!width || !height) throw new Error("The cut-out came out empty");
      const staged = await runtime.assets.stage(webp);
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
            mediaType: "image/webp",
            format: "webp",
            width,
            height,
          },
          visibility: "public",
        },
        staged,
      );
      return { id };
    },
  });
}
