import {
  imageMediaType,
  imageMetadataFor,
  tryParseDataUrl,
} from "@brains/image";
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
  reader: { exclude: "Drawn for a visitor from their description." },
  metadata: paperstagePieceMetadataSchema,
  config: {
    embeddable: false,
    binaryStorage: "asset",
    fullTextSearchable: false,
    projectionSource: false,
    projectionSourceRole: "excluded",
    includeInBroadSearch: false,
    // A picture drawn for a talk goes with it, history included.
    deletedHistory: "purged",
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
            : {
                ...file,
                ...(file.format === "svg" && svgSize(content)),
                mediaType: imageMediaType(file.format),
              },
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

/** A traced drawing's size, from its viewBox: an SVG has no header to read it from. */
function svgSize(content: string): Partial<{ width: number; height: number }> {
  const base64 = tryParseDataUrl(content)?.base64;
  const text = base64 ? Buffer.from(base64, "base64").toString("utf-8") : "";
  const box =
    /<svg[^>]*\bviewBox="[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)"/.exec(text);
  const width = Math.round(Number(box?.[1]));
  const height = Math.round(Number(box?.[2]));
  return width > 0 && height > 0 ? { width, height } : {};
}
