import { recordFields } from "@brains/contracts";
import type { AnyEntityReads } from "./entity-runtime";

/** The entries a generation is to be written from, as its input names them. */
export interface SourceMaterialRequest {
  readonly sourceEntityType?: string | undefined;
  readonly sourceEntityIds?: readonly string[] | undefined;
}

/** Their text, none when the input names no source; or what is wrong. */
export type SourceMaterial =
  { readonly text: string | undefined } | { readonly error: string };

/**
 * The text of the entries a generation names as its source, each under its
 * title, so it is written from them rather than from whatever a knowledge
 * search on its prompt finds. They were resolved at the caller's scope,
 * which the run reads at.
 */
export async function readSourceMaterial(
  entities: AnyEntityReads,
  { sourceEntityType: entityType, sourceEntityIds }: SourceMaterialRequest,
): Promise<SourceMaterial> {
  const ids = sourceEntityIds ?? [];
  if (ids.length === 0) return { text: undefined };
  if (!entityType) {
    return { error: "sourceEntityType is required with sourceEntityIds" };
  }
  const sources = await Promise.all(
    ids.map(async (id) => ({
      id,
      entity: await entities.getEntity({ entityType, id }),
    })),
  );
  const missing = sources.filter(({ entity }) => !entity).map(({ id }) => id);
  if (missing.length > 0) {
    return {
      error: `Source not found: ${missing.map((id) => `${entityType}/${id}`).join(", ")}`,
    };
  }
  // Each source is read in the form its type's reads hand it back: a body
  // is text whatever it opens with, a document carries its header.
  const form = entities.getEntityReadForm(entityType);
  return {
    text: sources
      .flatMap(({ id, entity }) => {
        if (!entity) return [];
        const title = entity.metadata["title"];
        return [
          `## ${typeof title === "string" ? title : id}\n\n${recordFields(entity, form).body}`,
        ];
      })
      .join("\n\n---\n\n"),
  };
}
