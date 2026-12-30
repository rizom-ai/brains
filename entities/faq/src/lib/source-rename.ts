import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  internalFullScope,
  type ServiceEntityReads,
  type ServiceEntityWrites,
} from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import { faqSchema, type FaqEntity } from "../schemas/faq";
import { faqRecord, readFaq, type FaqParts } from "./faq-body";

const SCOPE = internalFullScope(
  "a renamed entry is cited by FAQs of every visibility",
);
/** The most FAQs one rename rewrites. */
const LIMIT = 500;

export interface SourceRenameDeps {
  entityService: Pick<ServiceEntityReads, "listEntities" | "getEntity"> &
    Pick<ServiceEntityWrites, "updateEntity">;
  logger: Pick<Logger, "warn">;
}

/**
 * A FAQ and its parts, or none when it cannot be read: it is logged and
 * left as it is, so one unreadable FAQ does not stop a rename for the rest.
 */
function readable(
  deps: SourceRenameDeps,
  entity: unknown,
): { faq: FaqEntity; parts: FaqParts } | undefined {
  try {
    const faq = faqSchema.parse(entity);
    return { faq, parts: readFaq(faq, "body") };
  } catch (error) {
    const id =
      typeof entity === "object" && entity !== null && "id" in entity
        ? String(entity.id)
        : "unknown";
    deps.logger.warn(
      `FAQ ${id} cannot be read, so the renamed source it may cite is left as it is`,
      { faqId: id, error: getErrorMessage(error) },
    );
    return undefined;
  }
}

/**
 * An entry a FAQ cites was renamed: each FAQ that cites it from this brain
 * cites it by its new id. A source cited from another brain is that brain's
 * entry, and stays as it is. Returns the FAQs rewritten.
 */
export async function followSourceRename(
  deps: SourceRenameDeps,
  renamed: { entityType: string; previousId: string; entityId: string },
): Promise<string[]> {
  const previous = `${renamed.entityType}:${renamed.previousId}`;
  const next = `${renamed.entityType}:${renamed.entityId}`;
  const citing = await deps.entityService.listEntities({
    entityType: "faq",
    options: {
      filter: { contentContains: previous, visibilityScope: SCOPE },
      limit: LIMIT,
    },
  });
  /** The FAQ citing the new id, or none when it does not cite the old one. */
  const recited = (entity: BaseEntity): BaseEntity | undefined => {
    const read = readable(deps, entity);
    if (!read) return undefined;
    const { frontmatter, answer, alternatives, sources } = read.parts;
    if (
      !sources.some(
        (source) => source.id === previous && source.brain === undefined,
      )
    )
      return undefined;
    const cited = sources.map((source) =>
      source.id === previous && source.brain === undefined
        ? { ...source, id: next }
        : source,
    );
    return {
      ...read.faq,
      ...faqRecord(frontmatter, answer, alternatives, cited),
    };
  };
  const updated: string[] = [];
  for (const entity of citing) {
    try {
      const outcome = await writeOnCurrent<BaseEntity>({
        from: entity,
        read: () =>
          deps.entityService.getEntity({
            entityType: "faq",
            id: entity.id,
            visibilityScope: SCOPE,
          }),
        change: recited,
        write: (faq, expectedContentHash) =>
          deps.entityService.updateEntity({
            entity: faq,
            options: { expectedContentHash, carriesNoReadContent: true },
          }),
      });
      if (outcome === "written") updated.push(entity.id);
    } catch (error) {
      deps.logger.warn(
        `FAQ ${entity.id} still cites the renamed source by its old id`,
        { faqId: entity.id, error: getErrorMessage(error) },
      );
    }
  }
  return updated;
}
