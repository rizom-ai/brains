import {
  askContentFromRecord,
  type AskContent,
  type EntityContentForm,
} from "@brains/contracts";

/** A record as the Ask copy reads it: its visibility, its content and its fields. */
interface AskContentRecord {
  visibility: string;
  content: string;
  metadata?: Record<string, unknown>;
}

/** The reads the Ask copy is loaded through: the record and its read form. */
export interface AskContentReads {
  getEntity(request: {
    entityType: string;
    id: string;
  }): Promise<AskContentRecord | null>;
  getEntityReadForm(entityType: string): EntityContentForm;
}

/**
 * The public Ask copy a record holds, read in the form its reader holds it:
 * an ordinary read's is its type's read form, so a body is the
 * introduction, whatever it opens with, and its fields are its metadata.
 */
export function publicAskContent(
  entity: AskContentRecord | null,
  form: EntityContentForm,
): AskContent | undefined {
  if (entity?.visibility !== "public") return undefined;
  try {
    return askContentFromRecord(entity, form);
  } catch {
    // Malformed optional copy is omitted, never replaced with fallback prose.
    return undefined;
  }
}

/** Optional public copy: absence, private content and invalid authoring fail closed. */
export async function loadAskContent(
  entities: AskContentReads,
): Promise<AskContent | undefined> {
  try {
    const entity = await entities.getEntity({
      entityType: "ask-content",
      id: "ask-content",
    });
    return publicAskContent(entity, entities.getEntityReadForm("ask-content"));
  } catch {
    // A missing entity plugin or malformed optional copy must not break chat.
    return undefined;
  }
}
