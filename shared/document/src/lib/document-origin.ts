import { isPlainRecord } from "@brains/utils/predicates";
import { documentOriginSchema, type DocumentOrigin } from "../schemas/document";

/**
 * A document's origin: the one it declares, or for a document stored before
 * origins were declared, `rendered` when it names the entry it is a view of
 * and `uploaded` otherwise. Rules about documents read this.
 */
export function documentOrigin(metadata: {
  origin?: unknown;
  sourceEntityType?: unknown;
  sourceEntityId?: unknown;
}): DocumentOrigin {
  const declared = documentOriginSchema.safeParse(metadata.origin);
  if (declared.success) return declared.data;
  return typeof metadata.sourceEntityType === "string" &&
    metadata.sourceEntityType !== "" &&
    typeof metadata.sourceEntityId === "string" &&
    metadata.sourceEntityId !== ""
    ? "rendered"
    : "uploaded";
}

/**
 * Stored metadata with its origin: added to a document stored before origins
 * were declared, so its next save writes the field. Current metadata, and
 * anything that is not metadata, comes back unchanged.
 */
export function withDocumentOrigin(stored: unknown): unknown {
  if (!isPlainRecord(stored) || stored["origin"] !== undefined) return stored;
  return { ...stored, origin: documentOrigin(stored) };
}
