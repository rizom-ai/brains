import { imageMetadataFor } from "@brains/image";
import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { paperstagePieceMetadataSchema } from "@brains/paperstage-format";
import { drawPieceJob } from "./jobs/draw-piece";
import { redrawPieceJob } from "./jobs/redraw-piece";

/**
 * A piece, or a strip of scenery for a layered scene, that a visitor
 * described and the brain drew, cut out of its green: the bytes in an
 * asset, what was asked, for which stage and how far back, beside them. The
 * intake plugin serves it at `/paperstage/drawn/<id>.webp`.
 */
export const paperstagePiece: EntityDefinition<
  "paperstage-piece",
  typeof paperstagePieceMetadataSchema
> = defineEntity({
  type: "paperstage-piece",
  purpose: "A cut-out piece the brain drew for a visitor's paperstage.",
  metadata: paperstagePieceMetadataSchema,
  config: {
    embeddable: false,
    binaryStorage: "asset",
    fullTextSearchable: false,
    projectionSource: false,
    projectionSourceRole: "excluded",
    includeInBroadSearch: false,
  },
  // The bytes say their format and size; what was asked arrives beside them.
  markdown: {
    decode: ({ content }) => {
      const file = imageMetadataFor(content);
      return {
        content,
        metadata:
          file.format === undefined
            ? {}
            : { ...file, mediaType: `image/${file.format}` },
      };
    },
  },
  instructions:
    "Drawn paperstage pieces are made by the draw job from a visitor's description; they are not written by hand.",
  // The job writes the type it is declared on, once it is defined.
  jobs: {
    draw: drawPieceJob(() => paperstagePiece),
    redraw: redrawPieceJob(() => paperstagePiece),
  },
});
