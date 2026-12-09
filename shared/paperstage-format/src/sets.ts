import { z } from "@brains/utils/zod";
import { IMAGE_ID, STAGE_NAME } from "paperstage";
import { paperstageStatusSchema } from "./metadata";

/**
 * A set of pieces: a title, whether visitors are offered it, and the stages
 * it suits (all, when it names none). Its body names its pieces.
 */
export const paperstageSetMetadataSchema: z.ZodObject<{
  title: z.ZodString;
  status: z.ZodDefault<typeof paperstageStatusSchema>;
  stages: z.ZodDefault<z.ZodArray<z.ZodString>>;
}> = z.object({
  title: z.string().min(1),
  status: paperstageStatusSchema.default("draft"),
  stages: z.array(z.string().regex(STAGE_NAME)).default([]),
});

export type PaperstageSetMetadata = z.output<
  typeof paperstageSetMetadataSchema
>;

/** A piece of a set: its image id, what it shows, and how it is put on a screen. */
export interface SetPiece {
  id: string;
  alt: string;
  /** The actor comment that places it. */
  actor: string;
}

const PIECE_LINE =
  /!\[([^\]\n]*)\]\(entity:\/\/image\/([^)\s]+)(?:\s+"((?:[^"\\\n]|\\.)*)")?\)/g;
const PLACING_WORD = /^([a-z]+)(?:=([a-z0-9-]+))?$/;
const DEFAULT_PLACING = 'size="m" enter="rise"';

/** The title's placing, quoted as the actor grammar reads it; anything else is dropped. */
function placing(title: string | undefined): string {
  if (title === undefined) return DEFAULT_PLACING;
  const words = title.split(/\s+/).flatMap((word) => {
    const found = PLACING_WORD.exec(word);
    if (!found) return [];
    const [, key, value] = found;
    if (key === "src" || key === "alt") return [];
    return [value === undefined ? `${key}` : `${key}="${value}"`];
  });
  return words.length > 0 ? words.join(" ") : DEFAULT_PLACING;
}

/** What an alt may say inside the actor comment. */
const plainAlt = (alt: string): string =>
  alt.replace(/-->/g, "").replace(/"/g, "").trim();

/**
 * The pieces a set's body names, in order, each once: every markdown image
 * of an image entity, `![alt](entity://image/<id> "placing")`. The title,
 * when given, places it (`place=bottom size=full keep`).
 */
export function setPieces(content: string): SetPiece[] {
  const seen = new Set<string>();
  return [...content.matchAll(PIECE_LINE)].flatMap((match) => {
    const [, rawAlt = "", id = "", title] = match;
    if (!IMAGE_ID.test(id) || seen.has(id)) return [];
    seen.add(id);
    const alt = plainAlt(rawAlt);
    return [
      {
        id,
        alt,
        actor: `<!-- .actor: src="${id}" alt="${alt}" ${placing(title)} -->`,
      },
    ];
  });
}

/**
 * Where the site serves a piece a published set names: the site build writes
 * each image an entity names as `/images/<id>.<format>`, its format from the
 * image's metadata.
 */
export function servedPieceUrl(
  id: string,
  metadata: Readonly<Record<string, unknown>>,
): string {
  const format = metadata["format"];
  return `/images/${id}.${typeof format === "string" && /^[a-z0-9]+$/.test(format) ? format : "png"}`;
}
